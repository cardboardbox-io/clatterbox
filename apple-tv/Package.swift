// swift-tools-version:5.9
// Lets the app's platform-independent core be unit tested with `swift test`
// on a Mac, without a simulator. The app target compiles the same files.
import PackageDescription

let package = Package(
    name: "ClatterboxCore",
    platforms: [.macOS(.v13), .tvOS(.v17)],
    products: [.library(name: "ClatterboxCore", targets: ["ClatterboxCore"])],
    targets: [
        .target(name: "ClatterboxCore", path: "ClatterboxTV/Core", exclude: ["README.md"]),
        .testTarget(name: "ClatterboxCoreTests", dependencies: ["ClatterboxCore"], path: "Tests/ClatterboxCoreTests"),
    ]
)
