# Trying Jarvis on your Mac

A checklist for the first real run. Each step says what to expect. Mark what worked and what
did not; the "Not verified on a Mac" list at the end is what was only tested on Linux or with fakes.

## 0. Get the branch

```bash
git clone -b claude/kind-bell-8mp3e9 https://github.com/yigitoo/superskill.git jarvis
cd jarvis
```

## 1. Install with the real installer (from your clone)

The site is not deployed yet, so point the installer at the clone:

```bash
JARVIS_REPO="$PWD" JARVIS_REF=claude/kind-bell-8mp3e9 sh site/install.sh
```

Expect: prerequisite checks (Node 20+, git, npm), a build into `~/.jarvis/app`, a `jarvis`
command in `~/.local/bin` (it prints the PATH line if needed), then `jarvis setup` starts.

## 2. `jarvis setup` (asks, then configures)

1. Your name (default from your macOS account).
2. Default coding agent; Claude sign-in check.
3. Project folders (default: the current git repo).
4. Skill pack into `~/.claude/skills`.
5. Speech in: whisper.cpp (`brew install whisper-cpp`, then the model download), Parakeet (English, needs transcribe.cpp built from source), or skip.
6. Speak back: browser voice (Turkish works), Kokoro-82M via mlx-audio (English and 8 others, no Turkish), or off.
7. Phone access: `tailscale serve --bg 7777` (never funnel).
8. Start at login (LaunchAgent with real paths).
9. Pairing QR: scan with the phone, add to Home Screen.

Re-run one step: `jarvis setup --step voice`. Preview without changes: `jarvis setup --dry-run`.

## 3. Checks

```bash
jarvis doctor
```

```bash
jarvis speech status
```

```bash
jarvis speech say "Good evening. All systems are ready."
```

## 4. Phone (PWA)

- Home shows today's date, approvals and tasks.
- Hold to talk in Turkish: the pill braids while you speak, irons flat while transcribing, sweeps while thinking, and Jarvis answers aloud in Turkish (browser voice).
- Ask for something risky (for example a force push): a high-risk card appears; Deny is primary, Allow needs a hold.

## 5. Desktop app (Tauri)

```bash
npm run dev -w apps/jarvis-desktop
```

- Hold Option+Shift+Space anywhere: the pill appears at the top centre, also over a full-screen app.
- Release: transcribing, thinking, replying, done; the pill hides itself.
- Talk again while Jarvis is speaking: it should stop at once.
- Tray: "Talk to Jarvis", the Talk Shortcut submenu (bindings, hold or toggle).
- Option+Space opens the HUD.

## Not verified on a Mac

- install.sh interactive path through `/dev/tty`; `launchctl bootstrap`; `id -F` default name.
- whisper-server, transcribe-cli (Parakeet) and mlx-audio (Kokoro) with real models; quality and latency.
- Microphone capture in the pill window (WKWebView), the pill over full-screen Spaces, the notch offset.
- Clicking the pill may bring Jarvis to the front (it is not a non-activating NSPanel yet).
- iOS audio unlock on the first push-to-talk; real Safari voices.
- install.ps1 (Windows) has never been run.

Report anything that fails with the command, what you expected and what happened.
