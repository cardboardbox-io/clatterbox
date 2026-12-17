package board

import (
	"math/rand/v2"
	"strings"
	"testing"
	"time"
)

func TestLayoutCentersAndWraps(t *testing.T) {
	r := Layout("Stay hungry\nstay foolish\n- Steve Jobs", 22, 5, AlignCenter)
	if !r.Fits {
		t.Fatal("expected fit")
	}
	want := []string{
		"                      ",
		"     STAY HUNGRY      ",
		"     STAY FOOLISH     ",
		"     - STEVE JOBS     ",
		"                      ",
	}
	for i := range want {
		if r.Lines[i] != want[i] {
			t.Errorf("line %d = %q, want %q", i, r.Lines[i], want[i])
		}
	}
}

func TestLayoutWordWrap(t *testing.T) {
	r := Layout("the quick brown fox jumps over the lazy dog", 10, 5, AlignLeft)
	got := strings.Join(r.Lines, "|")
	want := "THE QUICK |BROWN FOX |JUMPS OVER|THE LAZY  |DOG       "
	if got != want || !r.Fits {
		t.Fatalf("got %q fits=%v", got, r.Fits)
	}
}

func TestLayoutLongWord(t *testing.T) {
	r := Layout("supercalifragilistic", 8, 3, AlignCenter)
	if r.Fits || r.Lines[0] != "SUPERCAL" || r.Lines[1] != "IFRAGILI" || r.Lines[2] != "  STIC  " {
		t.Fatalf("%q", r.Lines)
	}
}

func TestNormalize(t *testing.T) {
	if got := Normalize("Café “hi” — ok\t~"); got != "CAFE \"HI\" - OK  " {
		t.Fatalf("%q", got)
	}
}

func TestTokens(t *testing.T) {
	now := time.Date(2026, 12, 10, 15, 4, 0, 0, time.UTC)
	if got := ExpandTokens("{DAY} {DATE} {TIME}", now); got != "THURSDAY DEC 10 3:04 PM" {
		t.Fatalf("%q", got)
	}
}

func TestPlanOnlyChangedTiles(t *testing.T) {
	from := []string{"AB", "CD"}
	to := []string{"AX", "CD"}
	rng := rand.New(rand.NewPCG(1, 2))
	p := PlanTransition(from, to, 2, 6, DefaultTiming, rng)
	if len(p.Tiles) != 1 || p.Tiles[0].Index != 1 || p.Tiles[0].Delay != 25 {
		t.Fatalf("%+v", p)
	}
	n := len(p.Tiles[0].Chars)
	if n < 10 || n > 13 || len(p.Tiles[0].Colors) != n {
		t.Fatalf("steps %d", n)
	}
	if p.Duration != 25+n*70+450 {
		t.Fatalf("duration %d", p.Duration)
	}
}

func TestPlanDeterministic(t *testing.T) {
	a := PlanTransition(Blank(5, 2), []string{"HELLO", "WORLD"}, 5, 6, DefaultTiming, rand.New(rand.NewPCG(7, 7)))
	b := PlanTransition(Blank(5, 2), []string{"HELLO", "WORLD"}, 5, 6, DefaultTiming, rand.New(rand.NewPCG(7, 7)))
	if len(a.Tiles) != 10 || a.Tiles[9].Chars != b.Tiles[9].Chars {
		t.Fatal("plans differ")
	}
}

func TestFitPicture(t *testing.T) {
	got := FitPicture([]string{"rx", "bb"}, 4, 3)
	want := []string{" R  ", " BB ", "    "}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("row %d = %q, want %q (%q)", i, got[i], want[i], got)
		}
	}
	if !HasColor(got) || HasColor(Blank(4, 3)) {
		t.Fatal("HasColor")
	}
}

func TestPlanColorChange(t *testing.T) {
	rng := rand.New(rand.NewPCG(1, 2))
	blank := Blank(3, 1)
	p := PlanTransition(blank, blank, 3, 6, DefaultTiming, rng, []string{"   "}, []string{" R "})
	if len(p.Tiles) != 1 || p.Tiles[0].Index != 1 {
		t.Fatalf("%+v", p.Tiles)
	}
	p = PlanTransition(blank, blank, 3, 6, DefaultTiming, rng, []string{" R "}, []string{" R "})
	if len(p.Tiles) != 0 {
		t.Fatal("unchanged color should not animate")
	}
}
