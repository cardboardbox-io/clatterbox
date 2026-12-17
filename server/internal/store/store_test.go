package store

import "testing"

func TestOpenCreatesAndReloads(t *testing.T) {
	dir := t.TempDir()
	s, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	d := s.Snapshot()
	if len(d.Messages) == 0 || d.ServerID == "" {
		t.Fatal("expected defaults")
	}
	set := d.Settings
	set.Cols = 30
	if _, err := s.SetSettings(set); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SetMessages([]Message{{Text: "hi", Enabled: true}}); err != nil {
		t.Fatal(err)
	}
	s2, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	d2 := s2.Snapshot()
	if d2.ServerID != d.ServerID || d2.Settings.Cols != 30 || len(d2.Messages) != 1 || d2.Messages[0].ID == "" || d2.Messages[0].Align != "center" {
		t.Fatalf("%+v", d2)
	}
}

func TestValidation(t *testing.T) {
	s := DefaultSettings()
	s.Cols = 2
	if s.Validate() == nil {
		t.Fatal("cols")
	}
	s = DefaultSettings()
	s.AccentColors = []string{"red"}
	if s.Validate() == nil {
		t.Fatal("color")
	}
	if ValidateMessages([]Message{{Text: "x", Hold: -1}}) == nil {
		t.Fatal("hold")
	}
}
