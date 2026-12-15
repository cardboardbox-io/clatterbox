import Foundation

/// Messages pushed by the ClatterBox server over /api/events (see docs/PROTOCOL.md).
struct ServerEvent: Decodable {
    struct ServerInfo: Decodable {
        let name: String
        let version: String
    }

    let type: String
    let server: ServerInfo?

    // "frame" events
    let seq: Int?
    let cols: Int?
    let rows: Int?
    let grid: [String]?
    let source: String?
    let paused: Bool?
}
