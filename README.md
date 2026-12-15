# ClatterBox.

**Turn any TV into a retro split-flap display**, now with a native Apple TV app and a
home server you run on your Mac mini, the way Plex works.

![ClatterBox Screenshot](screenshot.png)

```
 ┌─────────────────────────────┐     Bonjour (_clatterbox._tcp)      ┌───────────────────┐
 │  Mac mini                   │ ◀──────── discovery ─────────────── │  Apple TV app     │
 │  ClatterBox server (Node)   │ ─ live frames (Server-Sent Events) ▶│  (SwiftUI, tvOS)  │
 │  • message playlist         │ ◀─── next / prev / pause (REST) ─── │                   │
 │  • admin web page           │                                     └───────────────────┘
 │  • web display              │ ─── same frames ──────────────────▶  any browser /display/
 └─────────────────────────────┘
```

The **server** decides what the board shows and pushes it to every display, so all the TVs in
the house flip in sync. Edit the playlist or push a one-off message ("DINNER IS READY") from any
phone or laptop browser.

## Repository layout

| Path | What it is |
|------|------------|
| [`server/`](server/) | Node.js server for the Mac mini. No dependencies. REST API, event stream, admin UI, Bonjour advertising, launchd installer. |
| [`server/public/display/`](server/public/display/) | The original FlipOff web board, now driven by the server. |
| [`apple-tv/`](apple-tv/) | Native tvOS app (SwiftUI). Native split-flap renderer, Bonjour discovery, Siri Remote control. |
| [`docs/PROTOCOL.md`](docs/PROTOCOL.md) | The HTTP/SSE protocol, for writing more clients. |

## 1. Run the server on your Mac mini

Requires Node.js 20+ (`brew install node`).

```bash
cd server
npm start            # try it in the foreground
npm test             # run the test suite
```

Open the **admin page** at `http://<mac-mini-ip>:7676/`. The address is printed at startup.

To run it permanently in the background (starts at login, restarts on crash, like Plex Media Server):

```bash
./server/macos/install.sh            # install and start
./server/macos/install.sh uninstall  # remove
```

Logs go to `~/Library/Logs/ClatterBox/server.log`. Messages and settings are kept in
`~/Library/Application Support/ClatterBox/clatterbox.json`.

> For it to run unattended, enable automatic login on the Mac mini (System Settings ▸ Users & Groups),
> since this is a per-user LaunchAgent. If macOS asks whether `node` may accept incoming network
> connections, click **Allow**.

| Environment variable | Default | Purpose |
|----------------------|---------|---------|
| `CLATTERBOX_PORT` | `7676` | HTTP port |
| `CLATTERBOX_NAME` | `ClatterBox on <hostname>` | Name shown on the Apple TV |
| `CLATTERBOX_DATA_DIR` | `~/Library/Application Support/ClatterBox` | Where data is stored |
| `CLATTERBOX_BONJOUR` | `1` | Set to `0` to disable network discovery |
| `CLATTERBOX_HOST` | `0.0.0.0` | Interface to listen on |

## 2. Build the Apple TV app

Requires a Mac with Xcode 15+ and [XcodeGen](https://github.com/yonaskolb/XcodeGen).

```bash
brew install xcodegen
cd apple-tv
xcodegen               # generates ClatterBoxTV.xcodeproj from project.yml
open ClatterBoxTV.xcodeproj
```

In Xcode, choose your team under *Signing & Capabilities* and change the bundle identifier
(`com.example.clatterbox.tv`) to your own. Then run it on the **Apple TV simulator** or on your Apple
TV, after pairing it under *Window ▸ Devices and Simulators*. With a free Apple ID the app
expires after 7 days. A paid developer account lets you keep it installed, or ship it through TestFlight.

On first launch the app asks for Local Network access. Allow it, and it connects to your server
automatically. If more than one server is found, it lets you pick. You can also type the
address by hand.

**Siri Remote**

| Button | Action |
|--------|--------|
| Swipe / click left, right | Previous / next message (on every display) |
| Play/Pause | Pause or resume rotation |
| Click (select) | Menu: server info, mute, choose another server |

## 3. Or use any browser as a display

Open `http://<mac-mini-ip>:7676/display/` on any screen. Press `F` for fullscreen, `M` to mute, and
the arrow keys or `Space` to control playback. Add `?name=Kitchen` to the URL to label it on the
admin page.

## Security note

Like many home media servers, ClatterBox trusts your local network: anyone on your Wi-Fi can edit
messages. Don't expose port 7676 to the internet.

## Credits

ClatterBox is based on [FlipOff](https://github.com/magnum6actual/flipoff), a free, MIT-licensed
split-flap display web app. The tile animation and the recorded flap sound come from it.

## License

MIT. Do whatever you want with it.
