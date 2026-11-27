import SwiftUI
import AVKit
import UIKit

struct NativeSource: Decodable, Hashable {
  let name: String?
  let url: String?
}
struct NativeEpisode: Decodable, Hashable {
  let season_number: Int?
  let episode_number: Int?
  let title: String?
  let name: String?
  let nativeStreamUrl: String?
  let nativeStreams: [NativeSource]?
  let episodes: [NativeEpisode]?
  var label: String { "S\(season_number ?? 1) E\(episode_number ?? 1) · " + (title ?? name ?? "Episode") }
  var sources: [NativeSource] {
    ([NativeSource(name:"Zorvi",url:nativeStreamUrl)] + (nativeStreams ?? [])).filter { s in
      guard let raw=s.url, let url=URL(string:raw),url.scheme=="https" else {return false}
      return ["m3u8","mp4"].contains(url.pathExtension.lowercased())
    }
  }
}
struct TitleEntry: Decodable, Identifiable {
  let id: Int
  let title: String?
  let name: String?
  let overview: String?
  let poster_path: String?
  let backdrop_path: String?
  let media_type: String?
  let nativeStreamUrl: String?
  let nativeStreams: [NativeSource]?
  let episodes: [NativeEpisode]?
  var label: String { title ?? name ?? "Untitled" }
  var poster: URL? {
    guard let path = poster_path, path.hasPrefix("/"), !path.contains("..") else { return nil }
    return URL(string: "https://image.tmdb.org/t/p/w342" + path)
  }
  var backdrop: URL? {
    guard let path = backdrop_path, path.hasPrefix("/"), !path.contains("..") else { return poster }
    return URL(string: "https://image.tmdb.org/t/p/w500" + path)
  }
  var sources: [NativeSource] {
    let all = [NativeSource(name:"Zorvi",url:nativeStreamUrl)] + (nativeStreams ?? [])
    return all.filter { src in
      guard let raw = src.url, let u = URL(string:raw), u.scheme == "https" else { return false }
      return ["m3u8","mp4"].contains(u.pathExtension.lowercased())
    }
  }
}
struct CatalogResponse: Decodable {
  let trending: [TitleEntry]?
  let movies: [TitleEntry]?
  let series: [TitleEntry]?
}
@MainActor final class CatalogModel: ObservableObject {
  static let test = TitleEntry(id:-1,title:"▶ Test Zorvi remote & player",name:nil,overview:"Original seven-second Zorvi player test clip. Not a movie.",poster_path:nil,backdrop_path:nil,media_type:"movie",nativeStreamUrl:"https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4",nativeStreams:nil,episodes:nil)
  @Published var trending: [TitleEntry] = [test]
  @Published var movies: [TitleEntry] = [test]
  @Published var series: [TitleEntry] = [test]
  @Published var status = "Loading Zorvi catalog…"
  func load() async {
    guard let url = URL(string:"https://zorvi.live/api/tv/catalog?language=en&region=US") else { return }
    do {
      let (data,response) = try await URLSession.shared.data(from:url)
      guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { status="Catalog unavailable — use Test Player"; return }
      let result=try JSONDecoder().decode(CatalogResponse.self,from:data)
      trending = [Self.test] + (result.trending ?? [])
      movies = [Self.test] + (result.movies ?? [])
      series = [Self.test] + (result.series ?? [])
      status = "◀ ▲ ▼ ▶ Navigate    Select: Open details    Menu: Back"
    } catch { status = "Catalog unavailable — you can still test the native video player." }
  }
}
enum TVAppearance: String, CaseIterable, Identifiable {
  case zorvi, netflix, prime
  var id: String { rawValue }
  var label: String { switch self { case .zorvi: return "Original Zorvi"; case .netflix: return "Netflix style"; case .prime: return "Prime style" } }
  var background: Color { switch self { case .zorvi: return Color(red:0.065,green:0.035,blue:0.13); case .netflix: return Color(red:0.055,green:0.055,blue:0.055); case .prime: return Color(red:0.035,green:0.075,blue:0.13) } }
  var panel: Color { switch self { case .zorvi: return Color(red:0.11,green:0.07,blue:0.18); case .netflix: return Color(red:0.14,green:0.14,blue:0.14); case .prime: return Color(red:0.075,green:0.15,blue:0.24) } }
  var accent: Color { switch self { case .zorvi: return Color(red:0.86,green:0.65,blue:1); case .netflix: return Color(red:0.95,green:0.09,blue:0.15); case .prime: return Color(red:0.35,green:0.75,blue:1) } }
  var columns: Int { self == .prime ? 3 : 4 }
  var artworkHeight: CGFloat { self == .prime ? 155 : 195 }
}
struct CatalogView: View {
  @StateObject private var model = CatalogModel()
  @StateObject private var tvAccount = TVLinkModel()
  @State private var showingAccount = false
  @State private var showingAppearance = false
  @State private var startupComplete = false
  @AppStorage("zorvi.tv.appearance") private var appearance = TVAppearance.zorvi
  @AppStorage("zorvi.tv.guest") private var guest = false
  @FocusState private var headerFocus: String?
  @State private var activeSection = 0
  @State private var selected: TitleEntry = CatalogModel.test
  @State private var opened: TitleEntry?
  @FocusState private var focusedID: Int?
  private var tabs = ["Trending","Movies","Series"]
  private var visibleTitles: [TitleEntry] {
    switch activeSection { case 1:return model.movies; case 2:return model.series; default:return model.trending }
  }
  private func show(_ item:TitleEntry) { selected=item }
  var body: some View {
    ZStack {
      appearance.background.ignoresSafeArea()
      VStack(alignment:.leading,spacing:19) {
        HStack(alignment:.center) {
          Text("ZORVI").font(.system(size:56,weight:.black)).foregroundStyle(appearance.accent)
          Spacer()
          Button("Appearance") { showingAppearance=true }.buttonStyle(.bordered).tint(appearance.accent).focused($headerFocus,equals:"appearance")
          Button(tvAccount.email == nil ? "Sign in" : "Account") {showingAccount=true}.buttonStyle(.bordered).tint(appearance.accent).focused($headerFocus,equals:"account")
        }
        Text("Discover").font(.system(size:33,weight:.bold)).foregroundStyle(.white)
        HStack(spacing:16) {
          ForEach(0..<tabs.count,id:\.self) { i in
            Button(tabs[i]) { activeSection=i; selected=visibleTitles.first ?? CatalogModel.test;focusedID=selected.id }
              .buttonStyle(.bordered).tint(activeSection == i ? appearance.accent : appearance.panel)
          }
        }
        HStack(alignment:.top,spacing:28) {
          ScrollView {
            LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:16),count:appearance.columns),spacing:20) {
              ForEach(visibleTitles) { item in
                Button { show(item) } label: {
                  VStack(alignment:.leading,spacing:8) {
                    ZStack {
                      RoundedRectangle(cornerRadius:14).fill(Color(red:0.24,green:0.14,blue:0.34))
                      if let u=(appearance == .prime ? item.backdrop : item.poster) {
                        AsyncImage(url:u) { image in image.resizable().scaledToFill() } placeholder:{Image(systemName:"film").font(.system(size:70)).foregroundStyle(.purple)}
                      } else {Text("Z").font(.system(size:68,weight:.black)).foregroundStyle(.purple)}
                    }.frame(height:appearance.artworkHeight).clipped().cornerRadius(14)
                    Text(item.label).font(.headline).lineLimit(2).foregroundStyle(.white)
                  }.frame(maxWidth:.infinity,alignment:.leading)
                    .padding(10).background(appearance.panel,in:RoundedRectangle(cornerRadius:16))
                }
                .buttonStyle(.card)
                .focused($focusedID,equals:item.id)
              }
            }.padding(12)
          }.frame(maxWidth:.infinity)
          VStack(alignment:.leading,spacing:19) {
            Text(selected.media_type=="tv" ? "TV SERIES":"MOVIE / SERIES").font(.footnote).bold().tracking(2).foregroundStyle(Color(red:0.88,green:0.72,blue:1))
            Text(selected.label).font(.system(size:34,weight:.bold)).foregroundStyle(.white).lineLimit(3)
            Text(selected.overview ?? "No description available.").font(.body).foregroundStyle(Color(red:0.80,green:0.75,blue:0.85)).lineLimit(9)
            Spacer(minLength:15)
            Text(selected.sources.isEmpty ? "No native-compatible stream is available for this title yet." : "Compatible native playback available.")
              .font(.caption).foregroundStyle(.gray)
            Button(selected.sources.isEmpty ? "Playback unavailable" : "▶ Play video") { if !selected.sources.isEmpty { opened=selected } }
              .disabled(selected.sources.isEmpty).buttonStyle(.borderedProminent).tint(.purple)
            Button("▶ Test player & remote") { opened=CatalogModel.test }.buttonStyle(.bordered).tint(.purple)
          }
          .padding(26)
          .frame(maxWidth:500,maxHeight:.infinity)
          .background(appearance.panel,in:RoundedRectangle(cornerRadius:20))
        }
        Text(model.status).font(.footnote).foregroundStyle(.gray)
      }.padding(.horizontal,56).padding(.vertical,30)
    }
    .task {
      await tvAccount.restore()
      if !startupComplete {
        startupComplete=true
        if tvAccount.email == nil && !guest { showingAccount=true }
      }
      await model.load()
    }
    .sheet(isPresented:$showingAccount,onDismiss:{headerFocus="account"}) {
      TVAccountView(model:tvAccount,onGuest:{guest=true},onLinked:{guest=false})
    }
    .sheet(isPresented:$showingAppearance,onDismiss:{headerFocus="appearance"}) {
      VStack(spacing:28) {
        Text("Choose your appearance").font(.largeTitle).bold()
        ForEach(TVAppearance.allCases) { choice in
          Button((appearance == choice ? "✓ " : "") + choice.label) {
            appearance=choice; showingAppearance=false
          }.buttonStyle(.borderedProminent).tint(choice.accent)
        }
        Button("Back") { showingAppearance=false }.buttonStyle(.bordered)
      }.padding(60).frame(maxWidth:.infinity,maxHeight:.infinity)
        .background(appearance.background).onExitCommand { showingAppearance=false }
    }
    .onChange(of: focusedID) { id in if let item=visibleTitles.first(where:{$0.id==id}) {selected=item} }
    .onChange(of: activeSection) { _ in selected=visibleTitles.first ?? CatalogModel.test }
    .fullScreenCover(item:$opened) { item in TitleDetail(item:item) }
  }
}

// Native tvOS player surface: the SwiftUI controls below are deliberately separate
// from AVPlayerLayer, giving focusable TV buttons and a five-second fade.
final class ZorviVideoSurface: UIView {
  override static var layerClass: AnyClass { AVPlayerLayer.self }
  var videoLayer: AVPlayerLayer { layer as! AVPlayerLayer }
}
struct NativeVideoView: UIViewRepresentable {
  let player: AVPlayer?
  func makeUIView(context: Context) -> ZorviVideoSurface {
    let v = ZorviVideoSurface()
    v.backgroundColor = .black
    v.videoLayer.videoGravity = .resizeAspect
    return v
  }
  func updateUIView(_ view: ZorviVideoSurface, context: Context) { view.videoLayer.player = player }
}
struct TitleDetail: View {
  let item: TitleEntry
  @Environment(\.dismiss) private var dismiss
  @State private var player: AVPlayer?
  @State private var isPlaying = false
  @State private var showControls = true
  @FocusState private var playerFocus: Bool
  @State private var idleTask: Task<Void, Never>?
  @State private var sourceMessage = false
  @State private var episodeMessage = false
  @State private var selectedEpisode: NativeEpisode?
  @State private var selectedSource = 0
  private var currentSources: [NativeSource] { selectedEpisode?.sources ?? item.sources }
  private var streamURL: URL? {
    guard currentSources.indices.contains(selectedSource), let raw=currentSources[selectedSource].url else { return nil }
    return URL(string:raw)
  }
  var body: some View {
    ZStack(alignment: .bottom) {
      Color.black.ignoresSafeArea()
      if let _ = streamURL {
        NativeVideoView(player: player).ignoresSafeArea()
        if showControls {
          VStack(alignment: .leading, spacing: 16) {
            Text(item.label).font(.title).bold().foregroundStyle(.white)
            HStack(spacing: 20) {
              Button(isPlaying ? "❚❚ Pause" : "▶ Play") { toggle() }
                .buttonStyle(.borderedProminent).focused($playerFocus)
              Button("−10 seconds") { seek(-10) }
              Button("+10 seconds") { seek(10) }
              Button("Sources") { sourceMessage = true }
              Button("Episodes") { episodeMessage = true }
              Button("Back") { dismiss() }
            }.buttonStyle(.bordered)
            Text("Controls disappear after 5 seconds · Press the remote to show them")
              .font(.footnote).foregroundStyle(.gray)
          }
          .padding(42)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background(Color(red: 0.08, green: 0.05, blue: 0.14).opacity(0.94))
          .transition(.opacity)
        }
      } else {
        VStack(spacing: 24) {
          Text(item.label).font(.title).bold()
          Text("No native-compatible video source is configured for this title. Zorvi's browser embeds cannot be passed directly to Apple TV AVPlayer.")
            .font(.title3).multilineTextAlignment(.center).frame(maxWidth: 900)
          Button("Back to titles") { dismiss() }.buttonStyle(.borderedProminent)
        }.padding(65).foregroundStyle(.white)
      }
    }
    .animation(.easeInOut(duration: 0.35), value: showControls)
    .onAppear {
      if let url = streamURL {
        player = AVPlayer(url: url)
        player?.play()
        isPlaying = true
        reveal()
      }
    }
    .onDisappear { idleTask?.cancel(); player?.pause() }
    .onMoveCommand { _ in reveal() }
    .onPlayPauseCommand {
      if !showControls { reveal() } else { toggle() }
    }
    .onExitCommand {
      if sourceMessage { sourceMessage=false; reveal() }
      else if episodeMessage { episodeMessage=false; reveal() }
      else { dismiss() }
    }
    .confirmationDialog("Choose source", isPresented:$sourceMessage, titleVisibility:.visible) {
      ForEach(Array(currentSources.enumerated()),id:\.offset) { offset,source in
        Button(source.name ?? "Server \(offset + 1)") {
          selectedSource=offset
          if let u=streamURL {player?.pause();player=AVPlayer(url:u);player?.play();isPlaying=true};reveal()
        }
      }
    }
    .confirmationDialog("Choose episode", isPresented:$episodeMessage, titleVisibility:.visible) {
      if let episodes=item.episodes {
        ForEach(Array(episodes.enumerated()),id:\.offset) { _,episode in
          Button(episode.label) {
            if !episode.sources.isEmpty {
              selectedEpisode=episode;selectedSource=0
              if let url=streamURL {player?.pause();player=AVPlayer(url:url);player?.play();isPlaying=true}
              reveal()
            }
          }.disabled(episode.sources.isEmpty)
        }
      }
    } message: {
      Text(item.episodes?.isEmpty == false ? "Only episodes with compatible licensed video streams can play." : "No playable episodes are configured for this series.")
    }
  }
  private func reveal() {
    idleTask?.cancel()
    let wasHidden = !showControls
    showControls = true
    if wasHidden { playerFocus=true }
    idleTask = Task {
      try? await Task.sleep(nanoseconds: 5_000_000_000)
      if !Task.isCancelled && !sourceMessage && !episodeMessage { showControls = false }
    }
  }
  private func toggle() {
    guard let player else { return }
    if isPlaying { player.pause() } else { player.play() }
    isPlaying.toggle()
    reveal()
  }
  private func seek(_ seconds: Double) {
    guard let player else { return }
    let current = player.currentTime().seconds
    if current.isFinite {
      player.seek(to: CMTime(seconds: max(0, current + seconds), preferredTimescale: 600))
    }
    reveal()
  }
}
