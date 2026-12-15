import Foundation
import Network
import Observation

struct DiscoveredServer: Identifiable, Hashable {
    let name: String
    let endpoint: NWEndpoint
    var id: String { name }
}

/// Finds ClatterBox servers advertised with Bonjour (`_clatterbox._tcp`), like Plex does.
@MainActor
@Observable
final class ServerBrowser {
    static let serviceType = "_clatterbox._tcp"

    private(set) var servers: [DiscoveredServer] = []
    private(set) var problem: String?
    @ObservationIgnored private var browser: NWBrowser?

    func start() {
        guard browser == nil else { return }
        let parameters = NWParameters()
        parameters.includePeerToPeer = false
        let browser = NWBrowser(for: .bonjour(type: Self.serviceType, domain: nil), using: parameters)

        browser.browseResultsChangedHandler = { [weak self] results, _ in
            let found = results.compactMap { result -> DiscoveredServer? in
                guard case let .service(name, _, _, _) = result.endpoint else { return nil }
                return DiscoveredServer(name: name, endpoint: result.endpoint)
            }
            .sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
            Task { @MainActor in self?.servers = found }
        }

        browser.stateUpdateHandler = { [weak self] state in
            Task { @MainActor in
                guard let self else { return }
                switch state {
                case .ready:
                    self.problem = nil
                case .waiting:
                    // Usually means Local Network access was denied.
                    self.problem = "Allow ClatterBox to use the local network in Settings > Privacy."
                case .failed(let error):
                    self.problem = error.localizedDescription
                    self.restart()
                default:
                    break
                }
            }
        }

        browser.start(queue: .main)
        self.browser = browser
    }

    func stop() {
        browser?.cancel()
        browser = nil
    }

    func server(named name: String) -> DiscoveredServer? {
        servers.first { $0.name == name }
    }

    private func restart() {
        stop()
        Task {
            try? await Task.sleep(for: .seconds(2))
            start()
        }
    }

    /// Resolve a Bonjour endpoint to an http:// base URL by briefly connecting to it.
    nonisolated static func resolve(_ endpoint: NWEndpoint, timeout: TimeInterval = 5) async throws -> URL {
        let parameters = NWParameters.tcp
        if let ip = parameters.defaultProtocolStack.internetProtocol as? NWProtocolIP.Options {
            ip.version = .v4  // IPv4 URLs avoid link-local IPv6 scope headaches.
        }
        let connection = NWConnection(to: endpoint, using: parameters)
        let once = OnceFlag()

        return try await withCheckedThrowingContinuation { continuation in
            func finish(_ result: Result<URL, Error>) {
                guard once.claim() else { return }
                connection.cancel()
                continuation.resume(with: result)
            }

            connection.stateUpdateHandler = { state in
                switch state {
                case .ready:
                    if case let .hostPort(host, port)? = connection.currentPath?.remoteEndpoint,
                       let url = baseURL(host: host, port: port) {
                        finish(.success(url))
                    } else {
                        finish(.failure(URLError(.cannotFindHost)))
                    }
                case .failed(let error), .waiting(let error):
                    finish(.failure(error))
                default:
                    break
                }
            }
            connection.start(queue: .global())
            DispatchQueue.global().asyncAfter(deadline: .now() + timeout) {
                finish(.failure(URLError(.timedOut)))
            }
        }
    }

    nonisolated static func baseURL(host: NWEndpoint.Host, port: NWEndpoint.Port) -> URL? {
        let hostString: String
        switch host {
        case .ipv4(let address):
            hostString = address.rawValue.map { String($0) }.joined(separator: ".")
        case .ipv6(let address):
            let raw = "\(address)".split(separator: "%").first.map(String.init) ?? "\(address)"
            hostString = "[\(raw)]"
        case .name(let name, _):
            hostString = name
        @unknown default:
            return nil
        }
        return URL(string: "http://\(hostString):\(port.rawValue)")
    }
}

/// Thread-safe "only the first caller wins" flag for resuming a continuation once.
final class OnceFlag: @unchecked Sendable {
    private let lock = NSLock()
    private var claimed = false

    func claim() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if claimed { return false }
        claimed = true
        return true
    }
}
