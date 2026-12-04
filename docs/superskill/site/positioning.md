---
id: POS-site
title: "Jarvis positioning (one page)"
status: approved
date: 2026-12-04
---

# Positioning: Jarvis (one page, for the site)

Run by `copywriting`'s prerequisite rule: no positioning existed, so this is the short version.

| Field | Answer |
|---|---|
| Category | A self-hosted voice and phone remote for the coding agent on your own computer |
| For | Developers who already use Claude Code (or Codex, Gemini CLI, OpenCode) on a laptop or desktop |
| Who want | To start, follow and approve agent work when they are not at the keyboard |
| Current alternatives | SSH + tmux from a phone terminal; a hosted agent in the cloud; walking back to the desk |
| Unlike those | The agent stays on your machine with your repos and keys; your phone reaches it only over your own Tailscale network; every risky step is a card on your phone with the exact command; you can talk to it |
| Proof we can show | Open source (MIT), the code, real screenshots of the app, the install script itself, the security model in the daemon README. No users, logos or numbers exist yet, so none are shown. |

## Pillars (each must appear on the page)

1. **Yours, end to end.** Daemon on loopback, reached by `tailscale serve`, no Jarvis server, no public port.
2. **You hold the risky steps.** Low allowed, medium asks, high denied unless you hold Allow; 10 minutes of silence is a no.
3. **Talk to it.** Push to talk or say "Jarvis"; speech is transcribed on your computer.
4. **See the work.** Reports, tables and charts appear as they are written; one Markdown memory every assistant can read.

## Top objections and where they are answered

| Objection | Answer | Where |
|---|---|---|
| "Piping a script to sh?" | It never uses sudo; here is what it does in five lines; read it first | Install, next to the command |
| "Is my code going to a cloud?" | No Jarvis server; loopback plus your tailnet | How it works, Safety |
| "Can it push to main while I sleep?" | High risk asks every time, denied by default, expires after 10 minutes | Safety |
| "Is this finished?" | No release is tagged; it installs from source | Hero fine print, Install |
| "Windows?" | Experimental; WSL 2 recommended | Install tabs |
