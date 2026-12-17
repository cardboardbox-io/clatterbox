package service

import (
	"encoding/xml"
	"strings"
	"testing"
)

func TestRenderLaunchd(t *testing.T) {
	o := Options{Binary: "/usr/local/bin/clatterboxd", Args: []string{"--data", "/Users/rj/Library/Application Support/Clatterbox"}, User: "rj", Home: "/Users/rj", LogDir: "/Users/rj/Library/Logs/Clatterbox"}
	out, err := render(o, "darwin")
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"<string>io.cardboardbox.clatterboxd</string>",
		"<string>/usr/local/bin/clatterboxd</string>\n    <string>serve</string>\n    <string>--data</string>\n    <string>/Users/rj/Library/Application Support/Clatterbox</string>",
		"<key>UserName</key>\n  <string>rj</string>",
		"<string>/Users/rj/Library/Logs/Clatterbox/clatterboxd.log</string>",
		"<key>RunAtLoad</key>\n  <true/>",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("missing %q in\n%s", want, out)
		}
	}
	d := xml.NewDecoder(strings.NewReader(out))
	d.Strict = false
	for {
		if _, err := d.Token(); err != nil {
			if err.Error() != "EOF" {
				t.Fatal(err)
			}
			break
		}
	}
	o.PerUser = true
	out, _ = render(o, "darwin")
	if strings.Contains(out, "UserName") {
		t.Fatal("LaunchAgent must not set UserName")
	}
}

func TestRenderSystemd(t *testing.T) {
	o := Options{Binary: "/usr/local/bin/clatterboxd", Args: []string{"--data", "/var/lib/flip board"}, User: "rj", Home: "/home/rj"}
	if _, err := render(o, "linux"); err == nil {
		t.Fatal("expected quoting error for path with spaces")
	}
	o.Args = []string{"--data", "/var/lib/clatterbox"}
	out, err := render(o, "linux")
	if err != nil || !strings.Contains(out, "ExecStart=/usr/local/bin/clatterboxd serve --data /var/lib/clatterbox") || !strings.Contains(out, "User=rj") {
		t.Fatalf("%v\n%s", err, out)
	}
}

func TestPlistEscaping(t *testing.T) {
	if got := xmlEscape(`a&b<"c">`); got != "a&amp;b&lt;&quot;c&quot;&gt;" {
		t.Fatal(got)
	}
}
