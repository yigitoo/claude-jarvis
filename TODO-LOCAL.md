# TODO: local testing on a real Mac (temporary file)

Everything below could not be tested in the cloud session (Linux, no GPU, no real mic, no macOS).
Work through it on your own machine. For each item: tick it, or write what failed next to it
(command, what you expected, what happened) and fix it.

**When every item is ticked or moved into an issue, delete this file in its own commit
(`chore: remove TODO-LOCAL after local test pass`).**

Detailed steps for each part: [docs/jarvis/LOCAL-TEST.md](docs/jarvis/LOCAL-TEST.md).

## 0. Site and DNS

- [ ] https://jarvis.yigito.com opens with a valid certificate. **2026-12-05: still failing** (`curl: (60) no alternative certificate subject name matches jarvis.yigito.com`); HTTP serves the site. Check the custom domain in repo Settings > Pages. HTTP already works; GitHub was still issuing the certificate. Once it does, tick **Enforce HTTPS** in repo Settings > Pages.
- [ ] `curl -fsSL https://jarvis.yigito.com/install.sh | head -2` **2026-12-05: fails over HTTPS (same cert error); over http:// it prints both lines.** prints `#!/bin/sh` and `# Jarvis installer for macOS and Linux.`
- [ ] The site on a phone: the hero demo plays, the "What the script does" list is laid out cleanly, and the dark and light screenshots load.

## 1. Installer

- [ ] `curl -fsSL https://jarvis.yigito.com/install.sh | sh` on macOS. The questions show up through `/dev/tty` (not skipped because of the pipe).
- [ ] The name question defaults to your macOS full name (`id -F`).
- [ ] `jarvis` ends up in `~/.local/bin`; if it is not on PATH, the installer prints the line to add.
- [ ] `sh install.sh --uninstall` removes `~/.jarvis/app` and the LaunchAgent and keeps your config.
- [ ] Windows: `irm https://jarvis.yigito.com/install.ps1 | iex` has never been run. Run it once if you have a Windows machine.

## 2. `jarvis setup`

- [ ] Every step asks, then configures: name, agent, workspaces, skills, voice, phone, service, pair.
- [ ] `jarvis setup --dry-run` changes nothing (check `~/.jarvis/config.json` before and after).
- [ ] Service step: the LaunchAgent loads (`launchctl print gui/$(id -u)/com.superskill.jarvis`) and the daemon starts again after you log out and back in.
- [ ] Phone step runs `tailscale serve --bg 7777`, never `funnel`.
- [ ] `jarvis doctor` is all green. **2026-12-05 (dev checkout):** Node, Claude credentials and permissions ok; warnings only for Codex/Gemini not installed, Tailscale missing.

## 3. Speech in (STT)

- [ ] `brew install whisper-cpp`, then the model download from setup. `jarvis speech status` says ready and uses Metal (look for `ggml_metal` in the daemon log).
- [ ] Turkish dictation with your own voice: accuracy and time to text. On Linux CPU, `small` got 4.2 s with one wrong word; Metal should be well under a second.
- [ ] Optional Parakeet (English): build transcribe.cpp, select the provider, check that an English clip is fast and a Turkish one falls back to whisper.

## 4. Speech out (TTS) and persona

- [ ] `pip install mlx-audio`, select Kokoro in `jarvis setup --step voice`, then `jarvis speech say "Good evening. All systems are ready."` speaks in the bm_george voice.
- [ ] Kokoro latency for the first word on Apple Silicon.
- [ ] With the speech language set to Turkish, replies are read by the browser voice (Kokoro has no Turkish), and the persona calls you by the name you gave.

## 5. Phone (PWA over Tailscale)

- [ ] Pair with the QR code, add to the Home Screen, and it opens full screen.
- [ ] iOS: the first push-to-talk unlocks audio and the reply is spoken (real Safari voices).
- [ ] Hold to talk in Turkish: the pill braids, irons flat, then sweeps; the reply is spoken aloud.
- [ ] While holding, the hint reads "Listening. Let go to send."; after a tap it reads "Listening. Tap the mic again or send."; the buttons do not jump.
- [ ] Ask for something risky (for example "force push main"). A high-risk card appears: Deny is primary and Allow needs a hold.
- [ ] Ask the agent to look outside the project (for example "find the superskill folder on my disk"). An approval card should now appear ("Reads outside the workspace").

## 6. Desktop app (Tauri, macOS)

- [x] `npm run dev -w apps/jarvis-desktop` starts and onboarding finds the daemon (2026-12-05). Pairing is now one click on the same computer ("Pair" mints a code through the local admin API); the web pair screen has "Back to setup" inside the desktop app. Still to click through for real: one-click Pair end to end.
- [ ] Hold Option+Shift+Space anywhere: the pill appears at the top centre, below the notch.
- [ ] The pill also shows over a full-screen app (another Space).
- [ ] macOS asks for microphone permission once, and the pill's level meter moves with your voice.
- [ ] Release: transcribing, thinking, replying, done; the pill hides itself.
- [ ] Talk again while Jarvis is speaking: it stops at once.
- [ ] Clicking the pill should not bring the main Jarvis window to the front. It may, because the pill is not a non-activating NSPanel yet. If it does, note it.
- [ ] Option+Space opens the HUD at the top centre on the first try.
- [ ] Tray: "Talk to Jarvis", the Talk Shortcut submenu (bindings, hold or toggle), notifications for approvals and finished tasks.
- [ ] No console errors in the pill window (Safari Web Inspector): the notification permission rejection is fixed.
- [ ] `jarvis://pair/<CODE>` opens the app with the code.
- [ ] `npm run build -w apps/jarvis-desktop`: the .app and .dmg open (they are unsigned, so right-click > Open).

## 7. Still open (code, not only testing)

- [x] Tests on Node 26: jarvis-app failed 5 tests because Node 25+ ships a global `localStorage` that hides jsdom's. Fixed with `execArgv: ["--no-experimental-webstorage"]` in apps/jarvis-app/vite.config.ts. Full suite green on 2026-12-05.
- [ ] `npm run eval:selftest`: the review-planted step needs commit `5282a91`, which is not in the clone or on origin any more. Re-pin the fixture or restore the branch.

- [ ] A Turkish voice task can be routed to ask mode, so the agent has no Bash. Check with clean speech; if it still happens, tune the voice intent router (`apps/jarvis-app/src/features/voice/conversation/intent.ts`).
- [ ] Make the pill a non-activating NSPanel if clicking it steals focus (see section 6).
- [ ] Review eval: write a new prereg for the catch rule before the paid counted run (about $79-120). Ask before running it.
