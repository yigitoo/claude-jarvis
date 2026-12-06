# Jarvis for Android

The Jarvis app on Android, as an installable APK, with real notifications: approval requests
(with **Allow** / **Deny** right on the notification), and tasks that finished, failed or were
cancelled. Tapping a notification opens the task or the approvals sheet.

The PWA in Chrome can't do this reliably: Android suspends a backgrounded tab, so the event
stream closes and nothing arrives until you open the app again.

## How it works

```
phone                                              your computer (tailnet only)
┌─────────────────────────────┐                    ┌──────────────────────────────┐
│ MainActivity (WebView)      │ ── https ────────▶ │ tailscale serve → daemon     │
│   the same Jarvis web app,  │                    │   serves the app + /v1 API   │
│   loaded from your computer │                    │                              │
│ EventStreamService          │ ── GET /v1/events ▶│   SSE: approvals, tasks      │
│   foreground service, holds │ ◀─ heartbeat 15 s ─│                              │
│   the stream, posts local   │                    │                              │
│   notifications             │ ── POST /v1/approvals/:id (Allow / Deny)          │
└─────────────────────────────┘                    └──────────────────────────────┘
```

- **The app** is the existing `apps/jarvis-app`, loaded in a WebView from your computer's address,
  so it is always the version your daemon serves and pairing (`jarvis pair`, `#pair=<code>`) works
  exactly as in the browser. Microphone (push-to-talk), camera and file attachments are wired to
  Android's permission prompts, for that address only.
- **The credential**: after you pair in the app, the shell reads the device token the web app
  stored (`localStorage["jarvis.device"]`, top frame of your computer's origin only) and keeps a
  copy in app-private storage for the background service. Unpairing in the app, or a 401 from the
  daemon (token revoked), stops the service and clears it. Backup and device transfer are off.
- **Notifications** come from `EventStreamService`, a foreground service (type `specialUse`) that
  keeps `GET /v1/events` open with `Last-Event-ID` resume and the web app's backoff, reconnects
  when the network comes back, starts again after a reboot, and on every connect syncs
  `GET /v1/approvals?status=pending` so nothing missed while offline is lost and answered
  approvals disappear. A small silent "Connected to <computer>" notification stays while it runs
  (Android requires it).
- While Jarvis is on screen nothing is posted (the app already shows it); an approval you saw but
  left unanswered becomes a notification when you leave the app.
- High-risk approvals offer only **Deny** on the notification; allowing them still needs the
  app's hold-to-allow.

### Why not Web Push or a TWA

| Option | Why not |
|---|---|
| Web Push (VAPID) from the daemon | On Android, Chrome's push service *is* Firebase Cloud Messaging: every notification would leave the tailnet through Google, and the daemon would need outbound access and a push subscription store. |
| Trusted Web Activity | It is Chrome with the same background limits; notifications would still need Web Push. A TWA also requires Digital Asset Links on a public origin. |
| Capacitor bundling the web app | Would need the daemon address configured at build time and CORS on the daemon; loading the app from the computer keeps the API same-origin and always in step with the daemon. |
| **Native shell + foreground service** (this) | No cloud service, no daemon changes, works only over your tailnet. Cost: a persistent connection (small; one heartbeat every 15 s) and an ongoing notification. |

## Build

Requirements (none are installed by the build script; it tells you what is missing):

- JDK 17 or newer (`brew install --cask zulu@17`)
- Android SDK with `platforms;android-36` and a `build-tools` (Android Studio, or
  `brew install --cask android-commandlinetools` then
  `sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"`).
  Found via `$ANDROID_HOME`, `$ANDROID_SDK_ROOT` or `~/Library/Android/sdk`.
- Gradle comes from the wrapper (`android/gradlew`, Gradle 9.4.1, Android Gradle Plugin 9.2.1).
  The first build downloads them and a few build artifacts from Google Maven / Maven Central.

```bash
npm run android:apk
```

Runs the JVM unit tests, builds `apps/jarvis-android/dist/jarvis-debug.apk` (debug-signed,
about 1 MB). With the phone connected over USB (Developer options → USB debugging):

```bash
npm run apk:install -w apps/jarvis-android
```

Other checks: `npm test -w apps/jarvis-android` (contract tests: the routes and storage key the
shell relies on still exist in `packages/protocol` and `apps/jarvis-app`), and
`cd apps/jarvis-android/android && ./gradlew lintDebug`.

## Install and pair

1. Phone: Tailscale on, signed in to the same tailnet as the computer.
2. Copy the APK to the phone and open it (allow "Install unknown apps" for your file manager), or
   use `npm run apk:install` above.
3. Open Jarvis, allow notifications.
4. Computer: `jarvis pair`. Paste the printed link (`https://<computer>.<tailnet>.ts.net/#pair=…`)
   into the app and tap **Connect**. The app pairs as in the browser.
5. Allow Jarvis to run in the background when asked (battery optimization), so approvals arrive
   on time.

Optional: Settings → Apps → Jarvis → Open by default → add the `*.ts.net` link, so scanning the
pairing QR opens Jarvis directly. Long-press the app icon for **Approvals** and **Change computer**.

## Manual test plan

Run on the phone (or an emulator against `http://10.0.2.2:7777`, the only cleartext address
allowed besides `localhost`). Before each step put Jarvis in the background (Home).

| # | Do | Expect |
|---|---|---|
| 1 | Fresh install, open, paste pairing link, Connect | App loads, pairs; "Connected to <computer>" silent notification appears; battery prompt once |
| 2 | From the computer start a `build` task that needs an approval (low/medium risk) | Heads-up "Approval needed · Medium risk" with the summary, **Deny** and **Allow** |
| 3 | Tap **Allow** | Notification shows "Sending…", then disappears; the task continues on the computer |
| 4 | Repeat 2, tap **Deny** | Same; the agent is told it was denied |
| 5 | Trigger a high-risk approval | Only **Deny**, text says to open Jarvis; tapping the body opens the app with the approvals sheet |
| 6 | Answer an approval on the computer/another device while its notification shows | Notification disappears |
| 7 | Let a task finish / fail | "Done: <title>" with the spoken summary / "Failed: <title>" with the error; tap opens that task |
| 8 | With Jarvis open on screen, trigger 2 and 7 | No notifications; leave the app with the approval unanswered → it appears then |
| 9 | Airplane mode 1 min while a task finishes, then back | Connection notification shows "Reconnecting…", then the finished task arrives (within 15 min) |
| 10 | Reboot the phone (don't open Jarvis) | Connection notification is back; approvals still arrive |
| 11 | `jarvis devices`, then `jarvis devices revoke <id>` for this phone | "Jarvis was unpaired" notification; service stops; app shows pairing |
| 12 | In the app: push-to-talk, attach a photo | Mic / camera permission prompt, then works |

Useful while testing: `adb logcat -s JarvisStream` and `adb shell dumpsys notification --noredact | grep jarvis`.

## Not done yet

- No release signing (debug key only) and no auto-update; rebuild and reinstall to update.
- Spoken replies play only while the WebView is alive (the service keeps the process, and the
  WebView is not paused in the background, but Android can still reclaim it). A native
  text-to-speech path for replies in the background would be a follow-up.
