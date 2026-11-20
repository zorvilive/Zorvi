import SwiftUI
import AVKit
struct TitleEntry: Decodable, Identifiable {
  let id: Int
  let title: String?
  let name: String?
  let overview: String?
  let poster_path: String?
  let nativeStreamUrl: String?
  var label: String { title ?? name ?? "Untitled" }
}
struct CatalogResponse: Decodable { let trending: [TitleEntry] }
@MainActor final class CatalogModel: ObservableObject {
  @Published var titles: [TitleEntry] = []
  @Published var status = "Loading Zorvi catalog…"
  func load() async {
    guard let url = URL(string: "https://zorvi.live/api/tv/catalog?language=en&region=US") else { return }
    do {
      let (data, response) = try await URLSession.shared.data(from: url)
      guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { status = "Service temporarily unavailable"; return }
      titles = try JSONDecoder().decode(CatalogResponse.self, from: data).trending
      status = titles.isEmpty ? "No titles returned" : ""
    } catch { status = "Could not load the catalog. Check your internet connection." }
  }
}
struct CatalogView: View {
  @StateObject private var model = CatalogModel()
  @State private var selected: TitleEntry?
  var body: some View {
    NavigationStack {
      ZStack {
        Color(red: 0.07, green: 0.04, blue: 0.13).ignoresSafeArea()
        VStack(alignment: .leading, spacing: 28) {
          Text("ZORVI").font(.system(size: 66, weight: .black)).foregroundStyle(.purple)
          Text("Discover movies & series").font(.title2).foregroundStyle(.white)
          if !model.status.isEmpty { Text(model.status).foregroundStyle(.white) }
          ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 320), spacing: 22)], spacing: 22) {
              ForEach(model.titles) { item in
                Button { selected = item } label: {
                  VStack(alignment: .leading, spacing: 10) {
                    Text(item.label).font(.title3).bold().lineLimit(2)
                    Text(item.overview ?? "").font(.caption).lineLimit(3)
                  }.frame(maxWidth: .infinity, minHeight: 135, alignment: .leading)
                    .padding(22).background(.purple.opacity(0.23), in: RoundedRectangle(cornerRadius: 18))
                }.buttonStyle(.card)
              }
            }
          }
          Text("Streaming requires a native-compatible, authorized video source.").font(.caption).foregroundStyle(.gray)
        }.padding(54)
      }
      .task { await model.load() }
      .sheet(item: $selected) { item in TitleDetail(item: item) }
    }
  }
}
struct TitleDetail: View {
  let item: TitleEntry
  @Environment(\.dismiss) private var dismiss
  @State private var player: AVPlayer?
  var body: some View {
    VStack(spacing: 24) {
      Text(item.label).font(.largeTitle).bold()
      Text(item.overview ?? "No description available.").font(.title3)
      if let raw = item.nativeStreamUrl, let url = URL(string: raw), url.scheme == "https", (raw.contains(".m3u8") || raw.contains(".mp4")) {
        VideoPlayer(player: player).frame(height: 500).onAppear { player = AVPlayer(url: url); player?.play() }
          .onDisappear { player?.pause() }
      } else {
        Text("Native playback isn't configured for this title. Zorvi's existing site uses browser-embedded sources that cannot be played directly by tvOS AVPlayer.").foregroundStyle(.secondary)
      }
      Button("Back") { dismiss() }
    }.padding(60).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color(red: 0.07, green: 0.04, blue: 0.13))
  }
}
