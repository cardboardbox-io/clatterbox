import AVFoundation

/// Plays the recorded split-flap clip (the same recording the web version embeds)
/// once per board change.
@MainActor
final class FlapSound {
    private var player: AVAudioPlayer?

    init() {
        // Ambient: mixes with other audio and respects the system volume.
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        guard let url = Bundle.main.url(forResource: "flap", withExtension: "mp3") else { return }
        player = try? AVAudioPlayer(contentsOf: url)
        player?.volume = 0.8
        player?.prepareToPlay()
    }

    func play() {
        guard let player else { return }
        player.currentTime = 0
        player.play()
    }
}
