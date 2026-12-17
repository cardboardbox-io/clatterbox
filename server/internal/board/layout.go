// Package board turns free-form message text into a fixed-size grid of
// split-flap characters, and plans the scramble animation between two grids.
//
// All layout and randomness lives here, on the server, so every display
// renders byte-for-byte identical frames.
package board

import (
	"strings"
	"time"
	"unicode"
)

// Charset is the set of characters a flap can show. Anything else is mapped
// to a close equivalent or dropped to a blank.
const Charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-!?'/:&@#$%+=()\"; "

// ScrambleCharset is what flaps flicker through while scrambling
// (matches the original web app).
const ScrambleCharset = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-!?'/: "

const (
	MinCols, MaxCols = 4, 60
	MinRows, MaxRows = 1, 20
)

// Align controls horizontal placement of each line.
type Align string

const (
	AlignCenter Align = "center"
	AlignLeft   Align = "left"
	AlignRight  Align = "right"
)

var replacer = strings.NewReplacer(
	"‘", "'", "’", "'", "“", "\"", "”", "\"",
	"–", "-", "—", "-", "…", "...", "\t", " ", "\r", "",
)

// Normalize upper-cases text and maps it onto Charset. Newlines are kept.
func Normalize(s string) string {
	s = replacer.Replace(s)
	var b strings.Builder
	for _, r := range strings.ToUpper(s) {
		switch {
		case r == '\n':
			b.WriteRune(r)
		case strings.ContainsRune(Charset, r):
			b.WriteRune(r)
		default:
			if f := fold(r); f != 0 {
				b.WriteRune(f)
			} else {
				b.WriteRune(' ')
			}
		}
	}
	return b.String()
}

// fold maps common accented letters to their base letter.
func fold(r rune) rune {
	const from = "ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝ"
	const to = "AAAAAACEEEEIIIINOOOOOOUUUUY"
	fr := []rune(from)
	for i, c := range fr {
		if c == r {
			return rune(to[i])
		}
	}
	if unicode.IsSpace(r) {
		return ' '
	}
	return 0
}

// ExpandTokens replaces live tokens such as {TIME} with their current value.
func ExpandTokens(s string, now time.Time) string {
	if !strings.Contains(s, "{") {
		return s
	}
	r := strings.NewReplacer(
		"{TIME}", now.Format("3:04 PM"),
		"{TIME24}", now.Format("15:04"),
		"{DATE}", strings.ToUpper(now.Format("Jan 2")),
		"{DAY}", strings.ToUpper(now.Weekday().String()),
		"{YEAR}", now.Format("2006"),
	)
	return r.Replace(s)
}

// Result is the outcome of laying out a message.
type Result struct {
	Lines []string `json:"lines"` // exactly rows entries, each exactly cols runes
	Fits  bool     `json:"fits"`  // false if text was truncated
}

// Layout word-wraps text onto a cols x rows board, centering it vertically
// and aligning each line horizontally.
func Layout(text string, cols, rows int, align Align) Result {
	text = Normalize(text)
	var lines []string
	fits := true
	for _, para := range strings.Split(text, "\n") {
		wrapped, ok := wrap(para, cols)
		fits = fits && ok
		lines = append(lines, wrapped...)
	}
	// Trim blank lines at the edges; vertical centering handles spacing.
	for len(lines) > 0 && strings.TrimSpace(lines[0]) == "" {
		lines = lines[1:]
	}
	for len(lines) > 0 && strings.TrimSpace(lines[len(lines)-1]) == "" {
		lines = lines[:len(lines)-1]
	}
	if len(lines) > rows {
		lines = lines[:rows]
		fits = false
	}
	out := make([]string, rows)
	top := (rows - len(lines)) / 2
	for r := range out {
		i := r - top
		if i >= 0 && i < len(lines) {
			out[r] = pad(lines[i], cols, align)
		} else {
			out[r] = strings.Repeat(" ", cols)
		}
	}
	return Result{Lines: out, Fits: fits}
}

// Blank returns an empty grid.
func Blank(cols, rows int) []string {
	out := make([]string, rows)
	for i := range out {
		out[i] = strings.Repeat(" ", cols)
	}
	return out
}

func wrap(para string, cols int) ([]string, bool) {
	words := strings.Fields(para)
	if len(words) == 0 {
		return []string{""}, true
	}
	ok := true
	var lines []string
	cur := ""
	for _, w := range words {
		for len([]rune(w)) > cols { // hard-break words longer than a line
			ok = false
			if cur != "" {
				lines = append(lines, cur)
				cur = ""
			}
			rw := []rune(w)
			lines = append(lines, string(rw[:cols]))
			w = string(rw[cols:])
		}
		switch {
		case cur == "":
			cur = w
		case len([]rune(cur))+1+len([]rune(w)) <= cols:
			cur += " " + w
		default:
			lines = append(lines, cur)
			cur = w
		}
	}
	if cur != "" {
		lines = append(lines, cur)
	}
	return lines, ok
}

func pad(line string, cols int, align Align) string {
	n := len([]rune(line))
	if n >= cols {
		return string([]rune(line)[:cols])
	}
	left := 0
	switch align {
	case AlignLeft:
		left = 0
	case AlignRight:
		left = cols - n
	default:
		left = (cols - n) / 2
	}
	return strings.Repeat(" ", left) + line + strings.Repeat(" ", cols-n-left)
}
