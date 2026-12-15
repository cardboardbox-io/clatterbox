import SwiftUI
import Observation

/// One tile's on-screen state. `flash` indexes `BoardPalette.scramble` while a
/// tile is scrambling; `settle` increments each time it lands, to trigger the flip.
struct TileState: Equatable {
    var char: Character = " "
    var flash: Int?
    var settle = 0
}

/// Split-flap animation engine, ported from the web version (Tile.js / Board.js):
/// changed tiles scramble through random characters and colors, staggered
/// left-to-right, top-to-bottom, then settle on their target character.
/// A single timer drives every tile so the whole board updates once per tick.
@MainActor
@Observable
final class BoardModel {
    static let scrambleChars = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-!?'/: ")
    static let tickInterval: TimeInterval = 0.07   // matches the web scramble interval
    static let staggerDelay: TimeInterval = 0.025  // per tile, as on the web

    private(set) var cols = 22
    private(set) var rows = 5
    private(set) var tiles: [TileState]
    private(set) var accentIndex = 0

    private struct Scramble {
        var startAt: Date
        var remaining: Int
        var step = 0
    }

    @ObservationIgnored private var targets: [Character]
    @ObservationIgnored private var scrambles: [Int: Scramble] = [:]
    @ObservationIgnored private var timer: Timer?

    init() {
        tiles = Array(repeating: TileState(), count: 22 * 5)
        targets = Array(repeating: " ", count: 22 * 5)
    }

    func tile(row: Int, col: Int) -> TileState {
        let index = row * cols + col
        return tiles.indices.contains(index) ? tiles[index] : TileState()
    }

    func resize(cols: Int, rows: Int) {
        guard cols != self.cols || rows != self.rows, cols > 0, rows > 0 else { return }
        scrambles.removeAll()
        self.cols = cols
        self.rows = rows
        tiles = Array(repeating: TileState(), count: cols * rows)
        targets = Array(repeating: " ", count: cols * rows)
    }

    /// Animate to a new grid. Returns true if any tile changes (so the caller can play the sound).
    @discardableResult
    func show(_ grid: [String]) -> Bool {
        let next = normalized(grid)
        let now = Date()
        var changed = false
        for index in next.indices where next[index] != targets[index] {
            targets[index] = next[index]
            scrambles[index] = Scramble(
                startAt: now.addingTimeInterval(Double(index) * Self.staggerDelay),
                remaining: 10 + Int.random(in: 0..<4)
            )
            changed = true
        }
        if changed {
            accentIndex += 1
            startTimer()
        }
        return changed
    }

    private func normalized(_ grid: [String]) -> [Character] {
        var out: [Character] = []
        out.reserveCapacity(cols * rows)
        for r in 0..<rows {
            let line = r < grid.count ? Array(grid[r].uppercased()) : []
            for c in 0..<cols {
                out.append(c < line.count ? line[c] : " ")
            }
        }
        return out
    }

    private func startTimer() {
        guard timer == nil else { return }
        let timer = Timer(timeInterval: Self.tickInterval, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.step() }
        }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
    }

    private func step() {
        let now = Date()
        var next = tiles
        for (index, var scramble) in scrambles where scramble.startAt <= now {
            if scramble.remaining > 0 {
                next[index].char = Self.scrambleChars.randomElement() ?? " "
                next[index].flash = scramble.step % BoardPalette.scramble.count
                scramble.step += 1
                scramble.remaining -= 1
                scrambles[index] = scramble
            } else {
                next[index].char = targets[index]
                next[index].flash = nil
                next[index].settle &+= 1
                scrambles[index] = nil
            }
        }
        tiles = next  // one observable change per tick
        if scrambles.isEmpty {
            timer?.invalidate()
            timer = nil
        }
    }
}

enum BoardPalette {
    struct Flash {
        let background: Color
        let text: Color
    }

    static let scramble: [Flash] = [
        Flash(background: Color(hex: 0x00AAFF), text: .white),
        Flash(background: Color(hex: 0x00FFCC), text: .white),
        Flash(background: Color(hex: 0xAA00FF), text: .white),
        Flash(background: Color(hex: 0xFF2D00), text: .white),
        Flash(background: Color(hex: 0xFFCC00), text: Color(hex: 0x111111)),
        Flash(background: Color(hex: 0xFFFFFF), text: Color(hex: 0x111111)),
    ]

    static let accents: [Color] = [
        Color(hex: 0x00FF7F), Color(hex: 0xFF4D00), Color(hex: 0xAA00FF),
        Color(hex: 0x00AAFF), Color(hex: 0x00FFCC),
    ]

    static let boardBackground = Color(hex: 0x1A1A1A)
    static let tileBackground = Color(hex: 0x111111)
    static let tileFace = Color(hex: 0x222222)
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}
