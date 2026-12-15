import SwiftUI

/// Settings sheet opened by clicking the remote on the board.
struct MenuView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Server") {
                    LabeledContent("Name", value: model.displayName)
                    LabeledContent("Address", value: model.baseURL?.absoluteString ?? "—")
                    LabeledContent("Status", value: statusText)
                }

                Section("Playback") {
                    Button(model.paused ? "Resume rotation" : "Pause rotation") {
                        model.togglePause()
                    }
                    Button("Next message") {
                        model.next()
                        dismiss()
                    }
                    Button(model.isMuted ? "Turn sound on" : "Turn sound off") {
                        model.toggleMute()
                    }
                }

                Section {
                    Button("Choose a different server") {
                        model.forgetServer()
                        dismiss()
                    }
                } footer: {
                    Text("Edit messages from any browser at \(model.baseURL?.absoluteString ?? "your server's address"). On the board, swipe or click left and right to change messages and press play/pause to pause rotation.")
                }
            }
            .navigationTitle("ClatterBox")
        }
    }

    private var statusText: String {
        switch model.status {
        case .idle: return "Not connected"
        case .connecting: return "Connecting…"
        case .connected: return "Connected"
        case .reconnecting(let reason): return "Reconnecting (\(reason))"
        }
    }
}
