import Foundation
import SwiftUI
import Security

private struct TVPairStart: Decodable { let code: String; let deviceSecret: String; let expiresIn: Int? }
private struct TVPairPoll: Decodable { let status: String; let accessToken: String? }
private struct TVAccountResult: Decodable { struct User: Decodable { let email: String }; let user: User }

/// Remote-friendly account linking: the password is entered on zorvi.live, never on the TV.
@MainActor final class TVLinkModel: ObservableObject {
    @Published var email: String? = nil
    @Published var code = ""
    @Published var status = "Select Connect to display a code."
    private var polling: Task<Void, Never>?
    @Published var connecting = false
    private var generation = 0
    private let key = "com.zorvi.tv.accountBearer"
    private let base = "https://zorvi.live/api/tv/device"

    private func request(_ endpoint: String, payload: [String: String]? = nil, bearer: String? = nil) async throws -> Data {
        guard let url = URL(string: base + endpoint) else { throw URLError(.badURL) }
        var request = URLRequest(url:url)
        request.timeoutInterval = 15
        request.setValue("application/json", forHTTPHeaderField:"Accept")
        if let bearer { request.setValue("Bearer " + bearer, forHTTPHeaderField:"Authorization") }
        if let payload {
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject:payload)
            request.setValue("application/json", forHTTPHeaderField:"Content-Type")
        }
        let (data,response) = try await URLSession.shared.data(for:request)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        guard (200..<300).contains(http.statusCode) else { throw NSError(domain:"ZorviTVHTTP",code:http.statusCode) }
        return data
    }
    private func readToken() -> String? {
        let query: [String:Any] = [kSecClass as String:kSecClassGenericPassword, kSecAttrAccount as String:key, kSecReturnData as String:true, kSecMatchLimit as String:kSecMatchLimitOne]
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary,&result) == errSecSuccess, let data = result as? Data else { return nil }
        return String(data:data,encoding:.utf8)
    }
    private func saveToken(_ token:String?) {
        let query: [String:Any] = [kSecClass as String:kSecClassGenericPassword,kSecAttrAccount as String:key]
        SecItemDelete(query as CFDictionary)
        if let token, let data=token.data(using:.utf8) {
            var record=query
            record[kSecValueData as String]=data
            record[kSecAttrAccessible as String]=kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(record as CFDictionary,nil)
        }
    }
    func restore() async {
        guard let token = readToken() else { return }
        do {
            let data = try await request("/me",bearer:token)
            email = try JSONDecoder().decode(TVAccountResult.self,from:data).user.email
        } catch {
            let e=error as NSError
            if e.domain == "ZorviTVHTTP" && (e.code == 401 || e.code == 403) { saveToken(nil);email=nil }
            else { status="Connection temporarily unavailable. Your saved account is retained." }
        }
    }
    func cancelPairing() {
        generation += 1
        polling?.cancel(); polling=nil; connecting=false; code=""
    }
    func connect() {
        cancelPairing()
        let current=generation
        connecting=true;status="Creating TV code…"
        polling=Task {
            defer { if current==generation { connecting=false } }
            do {
                let data=try await request("/start",payload:["deviceName":"Apple TV"])
                try Task.checkCancellation()
                guard current==generation else { return }
                let pair=try JSONDecoder().decode(TVPairStart.self,from:data)
                code=pair.code
                let deadline=Date().addingTimeInterval(Double(max(1,min(600,pair.expiresIn ?? 300))))
                status="Open zorvi.live/tv/activate on your phone and enter this code."
                while Date()<deadline {
                    try await Task.sleep(nanoseconds:4_000_000_000)
                    guard current==generation else { return }
                    do {
                        let poll=try await request("/poll",payload:["deviceSecret":pair.deviceSecret])
                        try Task.checkCancellation()
                        guard current==generation else { return }
                        let result=try JSONDecoder().decode(TVPairPoll.self,from:poll)
                        if result.status=="approved",let token=result.accessToken {
                            let info=try await request("/me",bearer:token)
                            try Task.checkCancellation()
                            guard current==generation else { return }
                            email=try JSONDecoder().decode(TVAccountResult.self,from:info).user.email
                            saveToken(token);code="";status="TV connected.";return
                        }
                    } catch is CancellationError { return }
                    catch {
                        let e=error as NSError
                        if e.domain=="ZorviTVHTTP" && (e.code==410 || e.code==400) { break }
                        status="Connection interrupted. Retrying while the code is valid."
                    }
                }
                code="";status="Code expired. Select Sign in to try again."
            } catch is CancellationError { }
            catch { if current==generation { code="";status="Unable to connect. Check your internet connection and retry." } }
        }
    }
    func signOut() {
        cancelPairing()
        if let token=readToken() {Task{_ = try? await request("/logout",payload:[:],bearer:token)}}
        saveToken(nil);email=nil;code="";status="Signed out of this TV."
    }
}

struct TVAccountView: View {
    @ObservedObject var model:TVLinkModel
    @Environment(\.dismiss) private var dismiss
    var onGuest: () -> Void = {}
    var onLinked: () -> Void = {}
    @FocusState private var signInFocus: Bool
    var body:some View {
        ZStack {
            Color(red:0.065,green:0.03,blue:0.13).ignoresSafeArea()
            VStack(alignment:.center,spacing:28) {
                Text("ZORVI").font(.system(size:60,weight:.black)).foregroundStyle(.purple)
                Text(model.email == nil ? "Connect your Apple TV" : "Account connected").font(.largeTitle).bold()
                if let email=model.email {Text(email).foregroundStyle(.white)}
                if !model.code.isEmpty {Text(model.code).font(.system(size:60,weight:.black,design:.monospaced)).foregroundStyle(Color(red:0.88,green:0.7,blue:1))}
                Text(model.status).font(.title3).multilineTextAlignment(.center)
                if model.email == nil {
                    Text("On your phone: zorvi.live/tv/activate").font(.title2).foregroundStyle(.white)
                    Button(model.connecting ? "Get new code" : "Sign in / create account") {model.connect()}.buttonStyle(.borderedProminent).focused($signInFocus)
                    Button("Continue as guest") {onGuest();dismiss()}.buttonStyle(.bordered)
                } else {Button("Sign out") {model.signOut()}.buttonStyle(.bordered)}
                Button("Back") {dismiss()}.buttonStyle(.bordered)
            }.padding(60).frame(maxWidth:900)
        }
        .onAppear { signInFocus = model.email == nil }
        .onChange(of:model.email) { value in if value != nil { onLinked();dismiss() } }
        .onDisappear { model.cancelPairing() }
        .onExitCommand { dismiss() }
    }
}
