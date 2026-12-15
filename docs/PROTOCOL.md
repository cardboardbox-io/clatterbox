# ClatterBox server protocol (API v1)

Everything is plain HTTP + JSON on port `7676` (default). Servers advertise themselves with
Bonjour/DNS-SD as **`_clatterbox._tcp`** with TXT records `path=/`, `api=1`, `version=<semver>`.

## Live updates: `GET /api/events`

A [Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html) stream.
Every event is a single `data:` line containing one JSON object with a `type` field. Clients
must not rely on blank-line event boundaries or `event:` names. (tvOS's `AsyncLineSequence`
drops blank lines.) Lines starting with `:` are heartbeats, sent every 15 s. Treat 45 s of
silence as a dead connection and reconnect.

Query parameters:

- `client`: a display name shown on the admin page, e.g. `Living Room`.
- `role=admin`: marks admin pages so they aren't listed as displays.

Event types:

```jsonc
// first event on every connection
{ "type": "hello", "server": { "name": "ClatterBox on Mac mini", "version": "0.1.0", "api": 1 }, "clientId": "…" }

// what the board should show; the current frame is also sent right after hello
{
  "type": "frame",
  "seq": 42,                 // increases per server run; ignore frames with seq <= last seen
  "cols": 22, "rows": 5,
  "grid": ["                      ", "     STAY HUNGRY      ", …],  // exactly `rows` strings of `cols` chars
  "source": "playlist",      // playlist | override | idle
  "messageId": "uuid-or-null",
  "paused": false,
  "overrideUntil": null      // epoch ms when a live message expires, or null
}

// messages, settings or connected displays changed (admin UIs refetch /api/state)
{ "type": "state" }
```

The server does all text layout (uppercasing, wrapping, centering), so clients just draw `grid`.
Animate only the tiles whose character changed.

## REST endpoints

| Method & path | Body | Result |
|---------------|------|--------|
| `GET /api/health` | | `{ ok, name, version, api }` |
| `GET /api/state` | | Everything: `server, config, limits, messages, frame, paused, override, displays` |
| `POST /api/next` · `/api/prev` | | Move through the playlist (clears any live message). Returns the new frame. |
| `POST /api/pause` · `/api/resume` | | Stop or restart automatic rotation. Returns the frame. |
| `POST /api/show` | `{ text, durationSec }` | Show text immediately; `durationSec: 0` = until cleared. |
| `POST /api/clear` | | End a live message and return to the playlist. |
| `POST /api/preview` | `{ text }` | `{ cols, rows, grid, overflow }` without showing anything. |
| `GET /api/messages` | | Playlist `[{ id, text, enabled }]` |
| `POST /api/messages` | `{ text, enabled? }` | Create; `201` with the message. |
| `PUT /api/messages/:id` | `{ text?, enabled? }` | Update. |
| `DELETE /api/messages/:id` | | Delete. |
| `PUT /api/messages/order` | `{ ids: [...] }` | Reorder; must list every id exactly once. |
| `PUT /api/config` | `{ cols?, rows?, intervalSec? }` | Board size (4–40 × 1–12) and seconds per message (5–3600). |

Errors are `{ "error": "message" }` with status 400 (validation) or 404.

Characters a tile can show: `A–Z 0–9` and `space . , - ! ? ' / : & # @ ( ) + = % $ ; "`.
Accents are stripped, smart quotes and dashes are converted, and anything else is dropped.
