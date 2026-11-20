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
  @Published var titles: [TitleEntry] = [TitleEntry(id: 0, title: "▶ Test video and remote controls", name: nil, overview: "Original seven-second video, not a movie.", poster_path: nil, nativeStreamUrl: "https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4")]
  @Published var status = "Loading Zorvi catalog…"
  func load() async {
    guard let url = URL(string: "https://zorvi.live/api/tv/catalog?language=en&region=US") else { return }
    do {
      let (data, response) = try await URLSession.shared.data(from: url)
      guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { status = "Service temporarily unavailable"; return }
      let catalog = try JSONDecoder().decode(CatalogResponse.self, from: data)
      titles = [TitleEntry(id: 0, title: "▶ Test video and remote controls", name: nil, overview: "Original seven-second player test video, not a movie.", poster_path: nil, nativeStreamUrl: "https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4")] + catalog.trending
      status = titles.isEmpty ? "No titles returned" : ""
    } catch { status = "Catalog unavailable. You can still test native playback using the first tile." }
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
// Native tvOS player surface: the SwiftUI controls below are deliberately separate
// from AVPlayerLayer, giving focusable TV buttons and a five-second fade.
import UIKit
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
  @State private var idleTask: Task<Void, Never>?
  @State private var sourceMessage = false
  private var streamURL: URL? {
    guard let raw = item.nativeStreamUrl, let url = URL(string: raw),
          url.scheme == "https", (["m3u8", "mp4"].contains(url.pathExtension.lowercased())) else { return nil }
    return url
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
                .buttonStyle(.borderedProminent)
              Button("−10 seconds") { seek(-10) }
              Button("+10 seconds") { seek(10) }
              Button("Sources") { sourceMessage = true }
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
    .onExitCommand { dismiss() }
    .alert("Sources", isPresented: $sourceMessage) {
      Button("OK", role: .cancel) { reveal() }
    } message: {
      Text("Only the configured native-compatible stream is available. The existing Zorvi catalog has no native stream list.")
    }
  }
  private func reveal() {
    idleTask?.cancel()
    showControls = true
    idleTask = Task {
      try? await Task.sleep(nanoseconds: 5_000_000_000)
      if !Task.isCancelled { showControls = false }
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
