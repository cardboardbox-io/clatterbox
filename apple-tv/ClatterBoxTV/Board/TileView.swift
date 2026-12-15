import SwiftUI

struct TileView: View {
    let tile: TileState
    let size: CGFloat

    var body: some View {
        let flash = tile.flash.map { BoardPalette.scramble[$0] }
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.05, style: .continuous)
                .fill(BoardPalette.tileBackground)
            RoundedRectangle(cornerRadius: size * 0.04, style: .continuous)
                .fill(flash?.background ?? BoardPalette.tileFace)
                .padding(max(1, size * 0.015))
            Text(String(tile.char))
                .font(.custom("HelveticaNeue-Bold", size: size * 0.52))
                .foregroundStyle(flash?.text ?? .white)
            // The mechanical seam across the middle of each flap.
            Rectangle()
                .fill(Color.black.opacity(0.3))
                .frame(height: max(1, size * 0.015))
        }
        .frame(width: size, height: size)
        .keyframeAnimator(initialValue: 0.0, trigger: tile.settle) { content, angle in
            content.rotation3DEffect(.degrees(angle), axis: (x: 1, y: 0, z: 0), perspective: 0.6)
        } keyframes: { _ in
            KeyframeTrack {
                CubicKeyframe(-8, duration: 0.15)
                CubicKeyframe(0, duration: 0.3)
            }
        }
    }
}
