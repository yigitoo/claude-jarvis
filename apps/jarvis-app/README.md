# Jarvis app

The phone and desktop front end for the Jarvis daemon (`apps/jarvis-daemon`). It's an installable PWA built with Vite, React 19, TypeScript and Tailwind v4. It talks only to your own computer, using the contract in `@superskill/protocol`.

With it you can:

- send a task by text or push-to-talk and watch it run live
- answer the agent's permission requests
- look at the reports it produces
- run computer-defined actions by tap, voice phrase or hand gesture
- search the shared brain

The same build runs inside the macOS desktop app (`apps/jarvis-desktop`), which adds a desktop layout, native notifications and a floating HUD.

## Develop

There are two ways to run the app locally.

Against the mock daemon (no agent, no keys):

```sh
npm run mock -w @superskill/jarvis-app   # mock daemon on 127.0.0.1:7777, seeded tasks
npm run dev  -w @superskill/jarvis-app   # Vite on :5173, proxies /v1 -> 127.0.0.1:7777
```

Open `http://localhost:5173/#pair=K7Q4M2XP` to pair with the mock.

Against a real daemon:

```sh
jarvis start            # 127.0.0.1:7777
jarvis pair             # prints http://.../#pair=<CODE>; use the code on :5173
JARVIS_DAEMON_URL=http://127.0.0.1:7791 npm run dev   # if the daemon runs elsewhere
```

`npm run dev` and `npm run build` first run `scripts/vendor-mediapipe.mjs`. That script copies the MediaPipe wasm files out of `node_modules` and downloads the gesture model once, checking its SHA-256. Both land in `public/vendor/`, which git ignores. Nothing loads from a CDN at runtime.

## Build

```sh
npm run build -w @superskill/jarvis-app   # tsc --noEmit && vite build -> dist/
```

The daemon serves `apps/jarvis-app/dist` itself (override with the daemon's `appDir` config), so the app and the API share one origin. You don't need CORS and the token never crosses origins.

Routing works like this:

- The app routes on the hash (`/#/t/<id>`), so it works on any static host.
- Real paths opened by the desktop app or the daemon's SPA fallback (`/hud`, `/t/abc`) are moved into the hash at startup by `shared/lib/pathRoute.ts`.

## Test

```sh
npm test -w @superskill/jarvis-app        # vitest + Testing Library (jsdom)
npm run test:e2e -w @superskill/jarvis-app   # Playwright smoke test against the mock (build first)
npm run screenshots -w @superskill/jarvis-app   # every screen, iPhone 15 + desktop, dark + light
ONLY=voice-pill SCHEMES=none npm run screenshots -w @superskill/jarvis-app   # just the voice pill (fake mic)
```

The unit tests cover:

- the SSE parser
- the event stream (resume, 401, stop)
- the API client (auth, Idempotency-Key, Last-Event-ID, problem+json, zod validation)
- the approvals reducer
- the task log fold
- voice phrase matching (Turkish diacritics), the wake word, gesture holds and table sorting
- the voice pill's look (silence draws a resting braid, the voice widens it, transcribing irons it flat, done clears from the middle, failure is coral), its springs and auto level, the voice mode state machine, the shared mic stream and the pill overlay
- speech engine selection, the daemon engine (WAV upload, mis-taps, errors), the WAV encoder and the 16 kHz downsampler
- the composer's idempotency behaviour
- the desktop notification handler
- the approval card, as a component test

The Playwright scripts use `require('playwright')`, falling back to `/opt/node-tools`. They never download browsers.

The smoke test steps through: pair from a `#pair=` link, create a task, stream it, approve, finish, and open the live artifact. It runs inside a stand-in for the desktop bridge, so it also checks the notifications and the Dock badge count.

The mock daemon (`test/mock/`) validates every response against the protocol schemas. Contract drift fails there first.

## Install on a phone

Install needs HTTPS. Service workers, the microphone and the camera all require a secure context.

1. On the computer, run `tailscale serve --bg 7777` and `jarvis config set publicUrl https://<machine>.<tailnet>.ts.net`.
2. Run `jarvis pair` and scan the QR code with the phone (Tailscale must be on). The app opens at `#pair=<code>` with the code filled in. The code is removed from the URL straight away.
3. Install the app:
   - iPhone: in Safari, tap Share, then Add to Home Screen. The app runs standalone, with a black-translucent status bar and safe-area insets.
   - Android: in Chrome, tap ⋮, then Install app.

If pairing fails, the app explains the likely cause in plain words: Tailscale is off, the page is on plain HTTP, the code expired, or too many tries.

## Desktop app

`apps/jarvis-desktop` injects `window.__JARVIS_DESKTOP__`. The contract is `apps/jarvis-desktop/ui/src/bridge-types.ts`, imported type-only via the `@jarvis-desktop/bridge` path alias, so there is a single source of truth.

When the bridge is present:

- `<html data-shell="desktop" data-platform="macos">` switches on the desktop layout at any window width.
- The top 52 px is a window drag region (`data-tauri-drag-region` plus `-webkit-app-region: drag`; controls are `no-drag`). On macOS the sidebar title strip leaves room for the traffic lights.
- `setPendingApprovals(n)` keeps the tray item and the Dock badge current.
- `notify()` fires for new approvals and finished tasks. It runs from the main window only, so the HUD never doubles a notification.
- `on("command")` focuses the composer, `on("approvals")` opens the approvals sheet, and `on("listening")` pauses or resumes the wake word.
- `/hud` is a compact composer with the last result and the pending count on a transparent background. It uses `hideHud()` and `showMain(path)`, and focuses the composer on `hud-shown`.
- Voice mode changes go to `setVoiceState(state)` (feature-detected; older desktop apps lack it), and the desktop app shows its own pill window at `/voice`. That page needs no pairing; it reads the state from `getState()` and `on("voice-state")`, draws the compact 136x32 pill and measures the microphone itself.

## Voice pill

While voice mode is on, a near-black pill shows a dot scope: a braided pair of oscilloscope traces that follow the voice, ported from Hex's Dot scope (MIT, see `NOTICE.md`). In the app it sits above the composer at 220x52 (43x9 dots); the desktop app's overlay under the menu bar is a compact 136x32 (53x11 dots). Tapping it stops voice mode (in talk mode: finishes and sends).

| Phase | When | Look |
|---|---|---|
| listening | dictation is on, or "Jarvis" was heard | warm ember; a resting braid that breathes, widened by your voice, with its history travelling outward |
| transcribing | released; the computer is writing it down | cool; the plate narrows and the braid irons flat under a sweeping beam |
| thinking | a voice task is running | cool; the braid keeps turning and light flows through it |
| replying | a result is being spoken | cool; the braid follows a synthetic voice (speech synthesis can't be measured) |
| done | dictation, a task or a reply finished | the field clears from the middle out as the plate fades (about 0.45 s) |
| failed | the mic or transcription failed | coral, with the reason under the pill (about 1.6 s) |

How it fits together (`features/voice/`):

- `voiceMode.ts` is the state machine (pure reducer plus a small store; done and failed settle to off on a timer). Dictation, the wake word, voice task creation, task events and `speak()` feed it.
- `pill/scope.ts` is the simulation: a fixed 240 Hz step, two voices with envelope and kick, braided helix traces, a 0.6 s phosphor tail, and a (brightness, freshness) pair per dot. `pill/autoLevel.ts` follows the speaker's peak (40 ms attack, 3 s release) over the room, with a 16 dB minimum span and a -60 dBFS floor, so quiet and loud mics look alike. `pill/spring.ts` springs the plate's width, scale, blur and opacity (0.30 s, 0.15 bounce; a 0.16 s fade with reduced motion).
- `pill/pillRenderer.ts` draws two-tone dots (base colour burning toward the core colour while the sound is fresh) on a canvas; `pill/palette.ts` picks the temperature. The plate, rim and top glint are CSS (`.jv-pill`).
- `pcmCapture.ts` is the page's one capture graph: an AudioWorklet on `micStream.ts`'s shared stream emits 16 kHz mono PCM and a loudness meter. The pill reads the meter (`pill/useMicMeter.ts`); the daemon speech engine records the PCM.
- `pill/VoicePill.tsx` runs the frame loop without React renders. The loop stops while the page is hidden; reduced motion holds a still braid.
- In the desktop app the page draws no pill; the native pill window does.

## Speech engines

`engine.ts` is one interface over two engines. Dictation and push-to-talk prefer the first that works:

1. **daemon**: when `GET /v1/speech/status` says ready, the app records 16 kHz PCM, sends it as WAV to `POST /v1/speech/transcriptions`, and the computer transcribes it locally (whisper.cpp). The text arrives once, after a short "transcribing" step. This works in the desktop webview and offline.
2. **web-speech**: the browser's recognizer (`recognition.ts`), with live words. Some browsers send audio to their vendor's cloud.

The hands-free wake word still uses Web Speech. Settings > Voice shows which engine is in use and why. Inside the desktop app, microphone errors point at System Settings, not browser site settings.

## Security and privacy

- **Token storage.** The device token lives in `localStorage` (`jarvis.device`). This is a deliberate trade-off. The PWA has to survive restarts without re-pairing, and there is no backend that could set an httpOnly cookie for it. The defenses:
  - no third-party scripts, and no CDN at runtime
  - DOMPurify on every piece of rendered markdown (`img`, `iframe`, `style` and `form` are forbidden)
  - revoking from the computer works immediately
  - any 401 returns the app to pairing
- **HTML reports** render in `<iframe sandbox="allow-scripts" srcdoc>`, never with `allow-same-origin`. The HTML is fetched with the bearer token, and the app wraps it in a CSP meta tag (`default-src 'none'`), so a report has no network access and can't reach the token.
- **Charts** are Vega-Lite rendered with the SVG renderer and the CSP-safe expression interpreter. Remote `data.url` is refused.
- **Idempotency.** Every `POST /v1/tasks` carries an `Idempotency-Key`. The key stays the same while the draft is unchanged, so retrying after a network error never starts a task twice.
- **Voice.** When the computer's speech-to-text is ready, dictation audio goes only to your own computer and is transcribed there. Otherwise speech recognition is the browser's, and some browsers, such as Chrome and Safari, send audio to their vendor's cloud. The wake word always uses the browser's. Speaking results aloud (`speechSynthesis`) is off by default. The hands-free "Jarvis" wake word is opt-in and pauses when the page is hidden.
- **Camera.** The camera is off by default and stops when the page is hidden. Gesture recognition runs on the device (MediaPipe wasm). Frames never leave the device. Only a snapshot that you explicitly attach is sent, at most 1568 px on the long side.

## Design principles

The app is a tool, not a landing page.

- **Layout.** Voice first, one composer docked at the bottom: "+" (photo, commands), the field, a mic for hold-to-talk dictation, and a round button that starts full voice mode (or sends, once there is text). The workspace, agent and mode sit in one context line above it that opens a sheet. Phones get a menu drawer (history, places, settings), an approvals button and a four-item bottom nav (Chat, Projects, Artifacts, Brain). From 1024 px, and always in the desktop app, the drawer becomes the sidebar and artifacts open in a split.
- **Home is about state, not a greeting.** The date and a state line ("2 need you · 1 running · 3 done today"), then work grouped by who acts next: Needs you, Jarvis is working, Done today, each with a count. Two columns on desktop. A task waiting for approval is never counted as running.
- **Type, color and space.** System fonts (SF Pro / Segoe / Inter as fallback) with ui-monospace for times, counts and code; one type scale (11/13/15/17 body/20/26/40). The "Ember" palette is defined once in `src/styles.css` in OKLCH with `light-dark()`: near-black or warm paper neutrals, ink for primary buttons, ember orange only for live signal (voice, running, attention, focus) and ember red only for danger (high risk, stop, failure). One radius scale (6/10/18/24); only icon and voice buttons are round. Spacing sits on a 4/8 pt grid and numbers are tabular. Surfaces separate by tone, not borders.
- **Identity.** A 7x7 dot-matrix "j" mark and the dot-matrix voice pill; a dot loader instead of spinners.
- **Risk decides emphasis.** On a high-risk request Deny is the primary button and Allow is a red hold-to-confirm (or press twice with a keyboard); there is no "remember" option.
- **Color carries meaning only.** Risk is calm (neutral) unless it is high. Status uses a glyph plus a word, never color alone.
- **Motion has a purpose:**
  - press feedback on pointer-down
  - sheets slide from the edge they live on
  - the running ring turns
  - toasts rise 12 px

  Each animation has a `prefers-reduced-motion` fallback.
- **Accessibility.** Touch targets are 44 px (32 px with a fine pointer). Safe-area insets are respected, and dark mode follows the system unless you override it. The app targets WCAG 2.2 AA:
  - focus moves to the new screen's heading
  - the stream, the approvals and the toasts use `aria-live`
  - modals are native `<dialog>`
  - every icon button has a label
- **No decoration.** No glass, emoji headings or hero sections. The one glow is a faint ember halo behind the voice pill while it listens.

## Code layout

```
src/
  app/            shell, routes, event-handler registry, providers
  shared/         api (one typed client, zod-validated), lib (sse, backoff, markdown, …), hooks, ui primitives
  features/<name>/{components,hooks,…}
                  tasks, approvals, composer, voice, actions, artifacts (renderer registry),
                  vision, brain, settings, auth, live (SSE), desktop (bridge), hud, computer,
                  home, projects, environments (new project, clone, servers), library, code
                  (CodeMirror, loaded lazily), databases, email, hub, issues, schedules,
                  palette, orb, viewers (PDF, docx, sheets), usage, timers
scripts/check-bundle.mjs
                  main-chunk size budget, run by `npm run build`
test/mock         mock daemon (Node, runs TS directly)
test/e2e          Playwright smoke test and screenshots
```

Types come only from `@superskill/protocol`. `shared/api/schemas.ts` holds the two shapes the protocol documents only in comments (table artifact content and the gestures list), and it builds them from protocol schemas.

## Protocol notes

- `GET /v1/brain/search` requires a non-empty `q`. Memory lives in Settings > Memory (`/brain` redirects there); brain pages open at `/brain/<slug>`.
- Brain slugs contain `/`. The app sends them URL-encoded (`decisions%2Fconnectivity`), and the daemon decodes them.
- Not in the protocol yet:
  - a schema for table artifact content (`{columns, rows}`)
  - a named schema for the gestures list (`GestureBinding[]`)
- Pairing codes are sent exactly as typed or scanned. The app doesn't change their case.
