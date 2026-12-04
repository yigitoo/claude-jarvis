# Jarvis desktop

A small native app around the Jarvis daemon that runs on your computer. The daemon serves the
Jarvis web app. This app wraps it in a real Mac window and adds the things a browser tab
can't do: a menu bar item, a system-wide Option+Space HUD, a hold-to-talk key with a voice
pill at the top of the screen, native notifications, a Dock badge and launch at login.

Built with [Tauri v2](https://v2.tauri.app). It works best on macOS and also builds on Linux
and Windows.

![Onboarding, daemon not running](../../docs/jarvis/screenshots/desktop-onboarding-light.png)

## Features

| | |
|---|---|
| Main window | Loads the daemon's web app (default `http://127.0.0.1:7777`). The page sees `window.__JARVIS_DESKTOP__` and switches to its desktop layout. |
| Onboarding | When the daemon doesn't answer, a bundled page shows how to start it, the live status (checked every 3 s) and a Check again button. Once the daemon is up, it pairs this computer. |
| macOS chrome | Transparent overlay titlebar with the title hidden, traffic lights inset to (20, 26), sidebar vibrancy, 760x520 minimum size. Window size and position are remembered. |
| Menu | Jarvis / Edit / View / Window / Help with standard roles, plus New Command (Cmd+N), Show HUD (Option+Space), Reload (Cmd+R). |
| Menu bar item | Monochrome template icon. Menu: Show Jarvis, Command…, Talk to Jarvis, Talk Shortcut (on/off, binding, hold or toggle), pending approvals (count), Pause listening, Open at login, Quit. |
| HUD | A frameless, translucent, always-on-top panel that loads `<daemon>/hud`, toggled with Option+Space. It hides on blur or Escape. |
| Talk key | Hold Option+Shift+Space (Alt+Shift+Space on Linux/Windows) anywhere to talk to Jarvis, release to send. See [Talk to Jarvis](#talk-to-jarvis). |
| Voice pill | Whenever Jarvis listens, transcribes, thinks or replies (voice mode in any Jarvis window, or the talk key), a 168x56 window with the dot-matrix pill at the top centre of the screen with the pointer, just under the menu bar or notch. It shows even when every other Jarvis window is hidden. Frameless, transparent, shadowless, never focused, not in the taskbar; on macOS it sits at the status window level on every Space, including over full-screen apps. It loads `<daemon>/voice` and is created hidden as soon as the daemon answers, so it appears instantly. |
| Notifications | Native notifications for approval requests and finished tasks. They are skipped while a Jarvis window has focus. |
| Dock badge | Shows the number of pending approvals. |
| Links | `jarvis://open`, `jarvis://command`, `jarvis://pair/<CODE>`. |
| Single instance | Launching the app a second time focuses the window that is already open. |

## Talk to Jarvis

Like Hex or macOS dictation: hold the talk key anywhere, speak, let go.

1. **Press** Option+Shift+Space (Alt+Shift+Space on Linux and Windows). The pill appears at the
   top of the screen at once, listening, and the microphone opens.
2. **Release.** The pill shows "transcribing" while your computer turns the audio into text
   (the daemon's local speech-to-text, the same engine as dictation in the web app), then
   "thinking" while Jarvis works on it as a voice task, then "replying" if spoken results are
   on, then it wipes away. A failure shows coral for a moment.

A press shorter than about 0.3 s is treated as a mis-tap and sends nothing. Pressing the key
while Jarvis is still speaking interrupts it. Clicking the pill while it listens sends what you
said so far. The tray item **Talk to Jarvis** does the same as the key in toggle mode.

**Change it** from the menu bar item, **Talk Shortcut**:

- **Use the Talk Shortcut** turns the global key on or off (the tray item keeps working).
- Pick a binding: Option+Shift+Space (default), Command+Shift+Space (Ctrl+Shift+Space elsewhere),
  or F13.
- **Hold to Talk** (default): press to start, release to send. **Press to Start and Stop**:
  press once to start, press again to send.

Any other binding goes in `desktop.json` in the app config directory (on macOS
`~/Library/Application Support/io.github.yigitoo.jarvis/desktop.json`), then restart Jarvis:

```json
{ "talkHotkey": { "enabled": true, "shortcut": "Ctrl+Alt+J", "mode": "hold" } }
```

The web app can also change it with `setTalkHotkey({ shortcut, mode, enabled })`. A binding
needs a modifier unless it is a function key, can't be Option+Space (the HUD), and is refused
if another app already holds it; the previous key then stays.

Why not a modifier on its own (hold Fn or Right Option, as Hex does)? The global shortcut
plugin registers key combinations only (Carbon hot keys on macOS). Watching a bare modifier
needs a keyboard event tap, which needs the Input Monitoring permission. Ctrl+Option+Space is
avoided because macOS uses it for "next input source".

How it works: the key is handled in Rust (`src/talk.rs`, a small tested state machine for
press, release, key repeat and toggle). On press it shows the pill as "listening" and sends the
pill page a `talk` event; the pill page records with the web app's own capture graph and speech
engine (`pcmCapture`, `daemonEngine`) and, on release, transcribes. The text then goes to the
main window (`voice-command`), which runs it exactly like "Jarvis, ...": a matching action, else a
voice task in the current workspace, with the thinking pill, the spoken reply and done. The
pill window records because it is the one window that is visible while you talk (a hidden
web view may not get the microphone), and it has nothing else to do.

## Build

Requirements: Node 20+, Rust stable. On Linux you also need
`libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev`.

```bash
npm install                                   # at the repo root (workspaces)
cd apps/jarvis-desktop
npm run dev                                   # run it (builds ui/ first)
npm run bundle                                # release bundles for this OS
npm run bundle -- --target universal-apple-darwin --bundles app,dmg   # macOS universal .dmg
npm run test:rust                             # Rust unit tests
npm run typecheck                             # onboarding page TS
```

`cargo check` needs `ui/dist` to exist, so run `npm run build:ui` once first. To regenerate the
icons after editing `assets/icon.svg`, render it to `assets/icon-1024.png`, then run
`npm run icons`.

The CI workflow (`.github/workflows/desktop.yml`) builds a universal macOS `.dmg` and a Linux
AppImage + `.deb` for `desktop-v*` tags or a manual run, and uploads them as artifacts.

### Signing and notarization (optional)

Builds are unsigned by default. If the repository has these secrets, the workflow signs and
notarizes the app: `APPLE_CERTIFICATE` (base64 `.p12` of a Developer ID Application
certificate), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, and for notarization
`APPLE_ID`, `APPLE_PASSWORD` (an app-specific password) and `APPLE_TEAM_ID`. The same
variables work for a local `npm run bundle`.

## Install the unsigned app on macOS

1. Open the `.dmg` and drag Jarvis to Applications.
2. The first time, right-click (or Control-click) Jarvis in Applications, choose **Open**,
   then click **Open** again in the dialog. macOS remembers your choice.
3. On macOS 15 and later that dialog may only offer "Done". In that case go to
   **System Settings -> Privacy & Security** and click **Open Anyway** next to Jarvis. You can
   also clear the quarantine flag in Terminal: `xattr -dr com.apple.quarantine /Applications/Jarvis.app`.

Only do this for a build you made yourself or downloaded from this repository's workflow
artifacts.

## First run

1. Start the daemon: `jarvis start`. The window notices within a few seconds.
2. Run `jarvis pair` in Terminal and type the 8-character code into the window, or open
   `jarvis://pair/<CODE>`.
3. The app opens the web app with the code, and the web app pairs itself (POST /v1/pair) the
   same way a phone does. This computer becomes a normal, revocable device.

To point the app at a different daemon, use **Change** next to the address (the app
restarts), or set `JARVIS_DAEMON_URL` for one launch. Plain `http://` is accepted only for
loopback. Any other host must use `https://`, for example from `tailscale serve`.

## Permissions

| Permission | Why | Where |
|---|---|---|
| Camera | "Look at this" snapshots and gesture control in the web app | `NSCameraUsageDescription`, entitlement `com.apple.security.device.camera` |
| Microphone | Voice input, the talk key, and the voice pill's live levels. macOS asks the first time the talk key or the mic button is used. | `NSMicrophoneUsageDescription`, `com.apple.security.device.audio-input` |
| Speech recognition | Speech to text | `NSSpeechRecognitionUsageDescription` |
| Notifications | Approval requests, finished tasks | Asked on first notification |
| Network (client) | Talking to the daemon | `com.apple.security.network.client`; ATS `NSAllowsLocalNetworking` for `http://127.0.0.1` |

The global shortcuts (Option+Space, the talk key) are Carbon hot keys on macOS, so they need
neither Accessibility nor Input Monitoring. On Linux they need an X11 session; global shortcuts
are not available under Wayland.

See `src-tauri/Info.plist` and `src-tauri/Entitlements.plist`.

## Security

- **One trusted origin.** Only pages from the configured daemon origin get the eight bridge
  commands, and nothing else. `submitVoiceCommand` is accepted from the pill window only. The bundled onboarding page gets only its own
  commands and two core permissions. All grants live in one file, `src-tauri/src/ipc_scope.rs`.
  There are no static capability files.
- **Navigation guard.** The main window, the HUD and the voice pill can only show bundled pages or the daemon
  origin. Other `http(s)` links open in your default browser. Everything else (`file:`,
  `javascript:`, …) is blocked. See `src/nav_policy.rs`.
- **No token in the native app.** The device token lives only in the web app's origin
  storage. Notifications are triggered by the web app, which already holds the authenticated
  event stream, so the native side never opens a second stream and never sees a credential.
- **Strict CSP** for the bundled page (`script-src 'self'`, no inline scripts). Pages served
  by the daemon keep the daemon's own headers.
- **No shell plugin.** Opening URLs goes through `tauri-plugin-opener` from Rust only. The
  page gets no opener permission.

## The bridge (for the web app)

The contract is in `ui/src/bridge-types.ts` and the implementation in `src-tauri/src/bridge.js`.
The web app should:

- call `notify({ title, body })` on `approval.requested` and when a task reaches a final state;
- call `setPendingApprovals(n)` whenever the pending count changes (this drives the tray item
  and the Dock badge);
- listen with `on("command", …)` to open its command bar (menu New Command, tray Command…),
  `on("approvals", …)` to show approvals, `on("listening", ({ paused }) => …)` to stop the
  microphone, and `on("hud-shown", …)` to focus the HUD input;
- in the HUD (`window === "hud"`), call `hideHud()` after submitting and `showMain("/tasks/<id>")`
  to open a result in the main window;
- call `setVoiceState(state)` (`"off" | "listening" | "speaking" | "thinking" | "replying"`) when
  voice mode changes. It is optional, so feature-detect it. Any state but `"off"` shows the pill
  window; `"off"` hides it. The window that set the state owns it, so another window's `"off"` is
  ignored; a click on the pill always turns it off. Every bridge window then gets
  `on("voice-state", ({ state }) => ...)`, and `getState()` includes `voiceState`.

For the talk key (newer apps; feature-detect both):

- the pill window (`window === "voice"`) listens with `on("talk", ({ action }) => ...)`:
  `"start"` means record now (the pill already shows listening), `"stop"` means finish. It reports
  `setVoiceState("transcribing")`, then calls `submitVoiceCommand(text)`; or `"failed"` / `"off"`
  while the turn is still its own. It never reports after the hand-off.
- the main window listens with `on("voice-command", ({ text }) => ...)` and runs the text as a
  spoken request (its own voice mode then drives the pill: thinking, replying, done).
- `setTalkHotkey(change)` changes the key; `getState()` includes `talkHotkey`.

Only state changes cross the bridge, never audio levels. The pill window opens the microphone
itself with `getUserMedia` while it shows "listening". That keeps IPC traffic to a few messages
per voice turn and keeps the waveform in step with the voice. WKWebView grants the page's request
(wry's default), and macOS asks once for the app (`NSMicrophoneUsageDescription`). WebKitGTK on
Linux denies any request nobody answers, so there the app grants the microphone and camera to its
own windows (`src/windows/mod.rs`), which can only show bundled or daemon pages. The main
window never opens a stream for the pill, so there is still only one.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Window keeps showing "Start Jarvis" | Run `jarvis start`, then check that `curl http://127.0.0.1:7777/v1/health` answers. If you use another port, set it with **Change**. |
| "Daemon speaks protocol vN" | Update the daemon or the app so both use the same protocol version. |
| Option+Space does nothing | Another app (Raycast, Alfred, an input source switcher) owns the shortcut. The menu item **Show HUD** still works. |
| The talk key does nothing | Another app may hold it (the log says "could not register"); pick another one under **Talk Shortcut**. Check that **Use the Talk Shortcut** is on. Without a running daemon the key opens the Jarvis window instead. |
| The pill shows coral right after talking | Usually: the web app isn't paired yet, no workspace is picked, or the daemon's speech-to-text isn't set up (`GET /v1/speech/status`). Open Jarvis to see which. |
| Camera or microphone blocked | Turn on access for Jarvis in System Settings -> Privacy & Security, then reload (Cmd+R). |
| Voice input unavailable | WKWebView may not provide the Web Speech API. The web app should fall back to typed input. |
| Pairing code rejected | Codes work once and expire after 5 minutes. Run `jarvis pair` again. |
| "App is damaged" / can't be opened | It's the quarantine flag on an unsigned build. See "Install the unsigned app" above. |
| Linux: no tray icon | Your desktop needs an AppIndicator/StatusNotifier host (for example the GNOME AppIndicator extension). |

## Layout

```
src-tauri/src/
  lib.rs, setup.rs        plugin wiring and the startup sequence
  config.rs               desktop.json, daemon address validation
  daemon.rs, watcher.rs   /v1/health probe; moves the window between onboarding and the web app
  pairing.rs, deep_link.rs  pairing code hand-off, jarvis:// links
  ipc_manifest.rs, ipc_scope.rs, commands/   IPC commands and every permission grant
  bridge.rs, bridge.js    window.__JARVIS_DESKTOP__
  windows/                main window, HUD, voice pill, per-platform chrome
  voice.rs                voice state and who may turn it off
  talk.rs                 the talk key: hold/toggle state machine, pill hand-off, settings
  actions.rs, menu.rs, tray.rs, shortcuts.rs, notifications.rs
ui/                       bundled onboarding page (plain TS + CSS, esbuild)
assets/                   icon source (SVG) and 1024 px master
```
