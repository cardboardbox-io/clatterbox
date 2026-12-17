package artist

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/anthropics/anthropic-sdk-go/v2/option"
)

func fakeAPI(t *testing.T, status int, reply string, seen *map[string]any, headers *http.Header) *httptest.Server {
	t.Helper()
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		if seen != nil {
			json.Unmarshal(raw, seen)
		}
		if headers != nil {
			*headers = r.Header.Clone()
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		io.WriteString(w, reply)
	}))
	t.Cleanup(ts.Close)
	return ts
}

func message(text, stop string) string {
	b, _ := json.Marshal(map[string]any{
		"id": "msg_1", "type": "message", "role": "assistant", "model": Model,
		"content":     []any{map[string]any{"type": "text", "text": text}},
		"stop_reason": stop, "usage": map[string]any{"input_tokens": 10, "output_tokens": 10},
	})
	return string(b)
}

func TestDraw(t *testing.T) {
	var req map[string]any
	var hdr http.Header
	ts := fakeAPI(t, 200, message(`{"title":"Heart","rows":["..RR..x",".rRRR","..R.."]}`, "end_turn"), &req, &hdr)
	a := &Artist{KeyFile: filepath.Join(t.TempDir(), "key"), Options: []option.RequestOption{option.WithBaseURL(ts.URL), option.WithMaxRetries(0)}}
	if err := a.SaveKey("sk-ant-test"); err != nil || !a.HasSavedKey() {
		t.Fatal(err)
	}
	pic, err := a.Draw(context.Background(), "a heart", 6, 4)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"..RR..", ".RRRR.", "..R...", "......"}
	if pic.Title != "Heart" || strings.Join(pic.Rows, "|") != strings.Join(want, "|") {
		t.Fatalf("%+v", pic)
	}
	key := hdr.Get("X-Api-Key")
	if key == "" {
		key = strings.TrimPrefix(hdr.Get("Authorization"), "Bearer ")
	}
	if req["model"] != Model || key != "sk-ant-test" {
		t.Fatalf("model %v key %q", req["model"], key)
	}
	oc := req["output_config"].(map[string]any)
	if oc["effort"] != "medium" || oc["format"].(map[string]any)["type"] != "json_schema" || req["fallbacks"] != "default" {
		t.Fatalf("request %v", req)
	}
	if !strings.Contains(hdr.Get("Anthropic-Beta"), "server-side-fallback-2026-07-01") {
		t.Fatalf("beta header %q", hdr.Get("Anthropic-Beta"))
	}
	if !strings.Contains(req["messages"].([]any)[0].(map[string]any)["content"].([]any)[0].(map[string]any)["text"].(string), "6 columns x 4 rows") {
		t.Fatal("board size missing from prompt")
	}
}

func TestDrawErrors(t *testing.T) {
	ts := fakeAPI(t, 200, message("", "refusal"), nil, nil)
	a := &Artist{KeyFile: filepath.Join(t.TempDir(), "key"), Options: []option.RequestOption{option.WithBaseURL(ts.URL), option.WithAPIKey("x"), option.WithMaxRetries(0)}}
	if _, err := a.Draw(context.Background(), "x", 4, 2); err == nil || !strings.Contains(err.Error(), "declined") {
		t.Fatal(err)
	}
	ts2 := fakeAPI(t, 401, `{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}`, nil, nil)
	a.Options = []option.RequestOption{option.WithBaseURL(ts2.URL), option.WithAPIKey("x"), option.WithMaxRetries(0)}
	if _, err := a.Draw(context.Background(), "x", 4, 2); err == nil || !strings.Contains(err.Error(), "credentials") {
		t.Fatal(err)
	}
	if _, err := a.Draw(context.Background(), "  ", 4, 2); err == nil {
		t.Fatal("empty description")
	}
	if a.SaveKey("has space") == nil {
		t.Fatal("bad key accepted")
	}
}
