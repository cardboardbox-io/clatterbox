import SwiftUI

@main
struct FlipOffTVApp: App {
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .onAppear {
                    // A wall display shouldn't fall asleep into the screensaver.
                    UIApplication.shared.isIdleTimerDisabled = true
                }
        }
    }
}
