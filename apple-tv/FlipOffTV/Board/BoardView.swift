import SwiftUI

/// The full board: dark housing, tile grid and the colored accent squares,
/// sized to fit whatever space it's given.
struct BoardView: View {
    let board: BoardModel

    private let gapRatio: CGFloat = 0.08
    private let sidePadRatio: CGFloat = 0.8
    private let topPadRatio: CGFloat = 0.5
    private let bottomPadRatio: CGFloat = 0.7

    var body: some View {
        GeometryReader { geo in
            let cols = CGFloat(board.cols)
            let rows = CGFloat(board.rows)
            let tile = min(
                geo.size.width / (cols + (cols - 1) * gapRatio + 2 * sidePadRatio),
                geo.size.height / (rows + (rows - 1) * gapRatio + topPadRatio + bottomPadRatio)
            )
            let gap = tile * gapRatio
            let width = tile * (cols + (cols - 1) * gapRatio + 2 * sidePadRatio)
            let height = tile * (rows + (rows - 1) * gapRatio + topPadRatio + bottomPadRatio)
            let accent = BoardPalette.accents[board.accentIndex % BoardPalette.accents.count]

            ZStack(alignment: .top) {
                RoundedRectangle(cornerRadius: tile * 0.3, style: .continuous)
                    .fill(BoardPalette.boardBackground)

                VStack(spacing: gap) {
                    ForEach(0..<board.rows, id: \.self) { row in
                        HStack(spacing: gap) {
                            ForEach(0..<board.cols, id: \.self) { col in
                                TileView(tile: board.tile(row: row, col: col), size: tile)
                            }
                        }
                    }
                }
                .padding(.top, tile * topPadRatio)

                HStack {
                    AccentSquares(color: accent, size: tile * 0.22)
                    Spacer()
                    AccentSquares(color: accent, size: tile * 0.22)
                }
                .padding(.horizontal, tile * 0.28)
                .padding(.top, tile * topPadRatio)
            }
            .frame(width: width, height: height)
            .position(x: geo.size.width / 2, y: geo.size.height / 2)
        }
    }
}

private struct AccentSquares: View {
    let color: Color
    let size: CGFloat

    var body: some View {
        VStack(spacing: size * 0.2) {
            ForEach(0..<2, id: \.self) { _ in
                RoundedRectangle(cornerRadius: size * 0.15)
                    .fill(color)
                    .frame(width: size, height: size)
            }
        }
        .animation(.easeInOut(duration: 0.5), value: color)
    }
}
