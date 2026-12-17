package board

import "strings"

// Picture tiles: instead of a character, a tile can come to rest showing a
// solid color, so the board can display simple pixel art. Pictures are
// stored as rows of color codes; '.' (or ' ') is an empty tile.

// ColorCode is a one-letter tile color.
type ColorCode = byte

// Palette maps color codes to colors. Order matters for the admin legend.
var Palette = []struct {
	Code byte   `json:"code"`
	Name string `json:"name"`
	Hex  string `json:"hex"`
}{
	{'R', "red", "#FF2D00"},
	{'O', "orange", "#FF7A00"},
	{'Y', "yellow", "#FFCC00"},
	{'G', "green", "#00C853"},
	{'T', "teal", "#00FFCC"},
	{'B', "blue", "#00AAFF"},
	{'N', "navy", "#1F3BFF"},
	{'V', "violet", "#AA00FF"},
	{'P', "pink", "#FF4FA3"},
	{'W', "white", "#FFFFFF"},
	{'K', "brown", "#8B5A2B"},
	{'A', "gray", "#8A8A8A"},
}

// PaletteMap returns code → hex, as sent to displays.
func PaletteMap() map[string]string {
	m := make(map[string]string, len(Palette))
	for _, p := range Palette {
		m[string(p.Code)] = p.Hex
	}
	return m
}

func isColor(c byte) bool {
	for _, p := range Palette {
		if p.Code == c {
			return true
		}
	}
	return false
}

// NormalizePicture upper-cases codes and turns anything unknown into '.'.
func NormalizePicture(rows []string) []string {
	out := make([]string, len(rows))
	for i, r := range rows {
		b := []byte(strings.ToUpper(r))
		for j, c := range b {
			if !isColor(c) {
				b[j] = '.'
			}
		}
		out[i] = string(b)
	}
	return out
}

// FitPicture centers (cropping or padding) a picture onto a cols x rows board.
// The result uses ' ' for "no color" so it lines up with character grids.
func FitPicture(pic []string, cols, rows int) []string {
	pic = NormalizePicture(pic)
	w := 0
	for _, r := range pic {
		if len(r) > w {
			w = len(r)
		}
	}
	out := make([]string, rows)
	top := (rows - len(pic)) / 2
	left := (cols - w) / 2
	for r := 0; r < rows; r++ {
		line := make([]byte, cols)
		for c := range line {
			line[c] = ' '
			pr, pc := r-top, c-left
			if pr >= 0 && pr < len(pic) && pc >= 0 && pc < len(pic[pr]) && pic[pr][pc] != '.' {
				line[c] = pic[pr][pc]
			}
		}
		out[r] = string(line)
	}
	return out
}

// HasColor reports whether a color grid has any colored tile.
func HasColor(colors []string) bool {
	for _, r := range colors {
		if strings.TrimSpace(r) != "" {
			return true
		}
	}
	return false
}
