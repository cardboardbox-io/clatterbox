import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if model.needsServerPicker {
                ServerPickerView()
            } else {
                BoardScreen()
            }
        }
        .onChange(of: model.browser.servers) {
            model.serversChanged()
        }
    }
}

/// The board, full screen. Siri Remote:
///   left / right  → previous / next message (on every display)
///   play/pause    → pause / resume rotation
///   click         → menu
struct BoardScreen: View {
    @Environment(AppModel.self) private var model
    @State private var showMenu = false

    var body: some View {
        ZStack(alignment: .bottom) {
            // A button with no visual styling: the reliable way on tvOS to
            // receive the remote's click while keeping the board focused.
            Button {
                showMenu = true
            } label: {
                BoardView(board: model.board)
                    .padding(.horizontal, 20)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .contentShape(Rectangle())
            }
            .buttonStyle(InvisibleButtonStyle())
            .onMoveCommand { direction in
                switch direction {
                case .left: model.previous()
                case .right: model.next()
                default: break
                }
            }
            .onPlayPauseCommand { model.togglePause() }

            if let banner = model.statusBanner {
                StatusPill(text: banner)
                    .padding(.bottom, 30)
                    .transition(.opacity)
            } else if model.paused {
                StatusPill(text: "Paused")
                    .padding(.bottom, 30)
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.3), value: model.statusBanner)
        .animation(.easeInOut(duration: 0.3), value: model.paused)
        .sheet(isPresented: $showMenu) {
            MenuView()
        }
    }
}

struct InvisibleButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
    }
}

struct StatusPill: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.callout.weight(.semibold))
            .foregroundStyle(.white.opacity(0.8))
            .padding(.horizontal, 28)
            .padding(.vertical, 12)
            .background(.white.opacity(0.1), in: Capsule())
    }
}
