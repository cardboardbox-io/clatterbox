import SwiftUI
import Observation

/// Which server the user picked. Bonjour choices are re-resolved on every
/// connect, so the Mac mini can change IP address without breaking anything.
enum ServerChoice: Codable, Equatable {
    case bonjour(name: String)
    case manual(url: URL)

    static let defaultPort = 7676

    /// Accepts "192.168.1.20", "macmini.local:7676" or a full http:// URL.
    static func url(from input: String) -> URL? {
        let trimmed = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        let withScheme = trimmed.contains("://") ? trimmed : "http://\(trimmed)"
        guard var components = URLComponents(string: withScheme), components.host?.isEmpty == false else { return nil }
        if components.port == nil { components.port = defaultPort }
        components.path = ""
        return components.url
    }
}

enum ConnectionError: LocalizedError {
    case serverNotFound(String)
    case badResponse(Int)

    var errorDescription: String? {
        switch self {
        case .serverNotFound(let name): return "Can't find \"\(name)\" on the network"
        case .badResponse(let code): return "Server responded with HTTP \(code)"
        }
    }
}

@MainActor
@Observable
final class AppModel {
    enum Status: Equatable {
        case idle
        case connecting
        case connected
        case reconnecting(String)
    }

    let browser = ServerBrowser()
    let board = BoardModel()
    @ObservationIgnored private let sound = FlapSound()

    private(set) var choice: ServerChoice?
    private(set) var status: Status = .idle
    private(set) var serverName: String?
    private(set) var baseURL: URL?
    private(set) var paused = false
    private(set) var isMuted: Bool

    @ObservationIgnored private var connectionTask: Task<Void, Never>?
    @ObservationIgnored private var autoSelectAllowed = true
    @ObservationIgnored private let defaults = UserDefaults.standard
    @ObservationIgnored private let decoder = JSONDecoder()
    @ObservationIgnored private let session = AppModel.makeSession()
    @ObservationIgnored private var lastSeq = 0

    private static func makeSession() -> URLSession {
        let config = URLSessionConfiguration.default
        // The server sends a heartbeat every 15s, so 45s of silence means the link is dead.
        config.timeoutIntervalForRequest = 45
        config.waitsForConnectivity = false
        return URLSession(configuration: config)
    }

    private enum Keys {
        static let choice = "serverChoice"
        static let muted = "muted"
    }

    init() {
        isMuted = defaults.bool(forKey: Keys.muted)
        if let data = defaults.data(forKey: Keys.choice),
           let saved = try? JSONDecoder().decode(ServerChoice.self, from: data) {
            choice = saved
        }
        browser.start()
        if choice != nil { connect() }
    }

    var needsServerPicker: Bool { choice == nil }

    /// Short message shown over the board while not connected.
    var statusBanner: String? {
        switch status {
        case .idle, .connected: return nil
        case .connecting: return "Connecting to \(displayName)…"
        case .reconnecting(let reason): return "Reconnecting to \(displayName)… (\(reason))"
        }
    }

    var displayName: String {
        if let serverName { return serverName }
        switch choice {
        case .bonjour(let name): return name
        case .manual(let url): return url.host() ?? url.absoluteString
        case nil: return "server"
        }
    }

    // MARK: - Server selection

    func select(_ choice: ServerChoice) {
        self.choice = choice
        if let data = try? JSONEncoder().encode(choice) { defaults.set(data, forKey: Keys.choice) }
        serverName = nil
        connect()
    }

    func forgetServer() {
        connectionTask?.cancel()
        connectionTask = nil
        choice = nil
        serverName = nil
        baseURL = nil
        status = .idle
        autoSelectAllowed = false
        defaults.removeObject(forKey: Keys.choice)
    }

    /// Zero-config: if there's exactly one server on the network, just use it.
    func serversChanged() {
        guard choice == nil, autoSelectAllowed, browser.servers.count == 1, let only = browser.servers.first else { return }
        select(.bonjour(name: only.name))
    }

    // MARK: - Remote control actions (the server is the source of truth for all displays)

    func next() { send("next") }
    func previous() { send("prev") }
    func togglePause() { send(paused ? "resume" : "pause") }

    func toggleMute() {
        isMuted.toggle()
        defaults.set(isMuted, forKey: Keys.muted)
    }

    private func send(_ action: String) {
        guard let baseURL else { return }
        var request = URLRequest(url: baseURL.appending(path: "api/\(action)"))
        request.httpMethod = "POST"
        Task {
            do {
                let (data, _) = try await session.data(for: request)
                if let frame = try? decoder.decode(ServerEvent.self, from: data) { handle(frame) }
            } catch {
                // The event stream will surface connection problems.
            }
        }
    }

    // MARK: - Connection loop

    private func connect() {
        connectionTask?.cancel()
        guard let choice else { return }
        status = .connecting
        connectionTask = Task { [weak self] in
            await self?.run(choice)
        }
    }

    private func run(_ choice: ServerChoice) async {
        var delay: Double = 1
        while !Task.isCancelled {
            do {
                let url = try await resolve(choice)
                baseURL = url
                try await streamEvents(from: url)
                delay = 1
                status = .reconnecting("connection closed")
            } catch {
                if Task.isCancelled { return }
                status = .reconnecting(error.localizedDescription)
            }
            try? await Task.sleep(for: .seconds(delay))
            delay = min(delay * 2, 15)
        }
    }

    private func resolve(_ choice: ServerChoice) async throws -> URL {
        switch choice {
        case .manual(let url):
            return url
        case .bonjour(let name):
            // Give the browser a few seconds to see the service after launch.
            for _ in 0..<20 {
                if let server = browser.server(named: name) {
                    return try await ServerBrowser.resolve(server.endpoint)
                }
                try await Task.sleep(for: .milliseconds(500))
            }
            throw ConnectionError.serverNotFound(name)
        }
    }

    /// Server-Sent Events: one JSON object per `data:` line. Blank lines are
    /// ignored, which matters because AsyncLineSequence drops them.
    private func streamEvents(from baseURL: URL) async throws {
        var url = baseURL.appending(path: "api/events")
        url.append(queryItems: [URLQueryItem(name: "client", value: UIDevice.current.name)])
        var request = URLRequest(url: url)
        request.setValue("text/event-stream", forHTTPHeaderField: "Accept")

        let (bytes, response) = try await session.bytes(for: request)
        if let http = response as? HTTPURLResponse, http.statusCode != 200 {
            throw ConnectionError.badResponse(http.statusCode)
        }
        for try await line in bytes.lines {
            guard line.hasPrefix("data:") else { continue }
            let payload = Data(line.dropFirst(5).utf8)
            guard let event = try? decoder.decode(ServerEvent.self, from: payload) else { continue }
            handle(event)
        }
    }

    private func handle(_ event: ServerEvent) {
        switch event.type {
        case "hello":
            serverName = event.server?.name
            lastSeq = 0  // the server may have restarted
            status = .connected
        case "frame":
            guard let grid = event.grid, let cols = event.cols, let rows = event.rows else { return }
            // Frames can arrive both from the stream and from command responses; drop stale ones.
            if let seq = event.seq {
                guard seq > lastSeq else { return }
                lastSeq = seq
            }
            status = .connected
            paused = event.paused ?? false
            board.resize(cols: cols, rows: rows)
            if board.show(grid), !isMuted { sound.play() }
        default:
            break
        }
    }
}
