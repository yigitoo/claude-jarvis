# Jarvis desktop

A small native app around the Jarvis daemon that runs on your computer. The daemon serves the
Jarvis web app. This app wraps it in a real Mac window and adds the things a browser tab
can't do: a menu bar item, a system-wide Option+Space HUD, native notifications, a Dock
badge and launch at login.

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
| Menu bar item | Monochrome template icon. Menu: Show Jarvis, Command…, pending approvals (count), Pause listening, Open at login, Quit. |
| HUD | A frameless, translucent, always-on-top panel that loads `<daemon>/hud`, toggled with Option+Space. It hides on blur or Escape. |
| Voice pill | While the web app is in voice mode, a 220x52 pill at the top centre of the screen with the pointer, just under the menu bar (the monitor's work area). Frameless, transparent, shadowless, on every space, never focused, not in the taskbar. It loads `<daemon>/voice`. |
| Notifications | Native notifications for approval requests and finished tasks. They are skipped while a Jarvis window has focus. |
| Dock badge | Shows the number of pending approvals. |
| Links | `jarvis://open`, `jarvis://command`, `jarvis://pair/<CODE>`. |
| Single instance | Launching the app a second time focuses the window that is already open. |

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
| Microphone | Voice input, and the voice pill's live levels | `NSMicrophoneUsageDescription`, `com.apple.security.device.audio-input` |
| Speech recognition | Speech to text | `NSSpeechRecognitionUsageDescription` |
| Notifications | Approval requests, finished tasks | Asked on first notification |
| Network (client) | Talking to the daemon | `com.apple.security.network.client`; ATS `NSAllowsLocalNetworking` for `http://127.0.0.1` |

See `src-tauri/Info.plist` and `src-tauri/Entitlements.plist`.

## Security

- **One trusted origin.** Only pages from the configured daemon origin get the six bridge
  commands, and nothing else. The bundled onboarding page gets only its own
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

Only state changes cross the bridge, never audio levels. The pill window opens the microphone
itself with `getUserMedia` while it shows "listening". That keeps IPC traffic to a few messages
per voice turn and keeps the waveform in step with the voice. WKWebView grants the page's request
(wry's default), and macOS asks once for the app (`NSMicrophoneUsageDescription`). The main
window never opens a stream for the pill, so there is still only one.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Window keeps showing "Start Jarvis" | Run `jarvis start`, then check that `curl http://127.0.0.1:7777/v1/health` answers. If you use another port, set it with **Change**. |
| "Daemon speaks protocol vN" | Update the daemon or the app so both use the same protocol version. |
| Option+Space does nothing | Another app (Raycast, Alfred, an input source switcher) owns the shortcut. The menu item **Show HUD** still works. |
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
  actions.rs, menu.rs, tray.rs, shortcuts.rs, notifications.rs
ui/                       bundled onboarding page (plain TS + CSS, esbuild)
assets/                   icon source (SVG) and 1024 px master
```
