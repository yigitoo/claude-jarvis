# Getting started

Jarvis runs Claude Code (or Codex, Gemini CLI, OpenCode) on your own computer and lets you drive it from your phone or the desktop app. Nothing goes through a cloud relay: your phone talks to your computer over your Tailscale network.

## 1. Install

On macOS or Linux, run:

```sh
curl -fsSL https://jarvis.yigito.com/install.sh | sh
```

The installer sets up anything that is missing, then starts `jarvis setup`:

- **Node.js 20+**: a private copy in `~/.jarvis/node`, downloaded from nodejs.org and checksum-verified. Nothing system-wide.
- **git**: from Homebrew or the Xcode Command Line Tools on macOS, and from your package manager on Linux. This is the only step that may ask for your password.
- **Claude Code CLI**: the official installer.
- **The `jarvis` command**: put into `~/.local/bin`, which is added to your `PATH`.

Run the same command again to upgrade. Use `--no-install-deps` if you would rather install the tools yourself.

On Windows use WSL 2, or the experimental PowerShell installer:

```powershell
irm https://jarvis.yigito.com/install.ps1 | iex
```

## 2. Set up

`jarvis setup` walks through each step and skips the ones already done:

- your agent;
- the folders it may work in;
- voice;
- Tailscale for the phone;
- the login service;
- pairing.

Run one step again with `jarvis setup --step <name>`. Check everything with:

```sh
jarvis doctor
```

## 3. Pair a phone or browser

```sh
jarvis pair
```

This prints a QR code and an 8-character code, single use, valid for 5 minutes. Scan the QR code with your phone, or type the code on the pairing screen. To see paired devices, or sign one out:

```sh
jarvis devices
jarvis devices revoke <id>
```

## 4. Desktop app (macOS)

The desktop app gives Jarvis a native window, a menu bar item and an Option+Space HUD. On the computer that runs Jarvis, it pairs with one click. To build and install it from a checkout into `/Applications`:

```sh
npm run desktop:install
```

Run it again to update. Your settings live outside the app bundle and are kept.

## 5. Give it work

Open the app and say or type what you want done. Low-risk steps run on their own. Anything risky waits for you, with the exact command and the reason:

- pushes;
- deletes;
- installs;
- network calls.

Deny is the default. Allow needs a hold. Requests nobody answers are denied after 10 minutes
(`approvalTimeoutMs` in `~/.jarvis/config.json`).

The first time you open the app there may be no project yet. Tap **New project** to start an empty
one (a git folder in `~/.jarvis/projects`), or allow a folder you already have on the computer:

```sh
jarvis workspace add ~/code/my-app
```

## What's in the app

- **Chat**: talk or type; every chat runs in one project. Pick the agent, mode (Ask, Plan, Build,
  Full access), and in Settings > Agents the Claude model and effort. The default is Opus 5.5 at
  medium effort, which answers faster than the Claude Code default.
- **Approvals**: the shield at the top. Risky steps wait here.
- **Projects**: your folders, new projects, GitHub clones, and projects on a server over SSH.
- **Library**: files you keep for Jarvis; add them to a message with + > From Library.
- **Code**: a code editor for a project, with vim keys and Cmd+click go to definition.
- **Databases**: connect Postgres, MySQL, MongoDB or SQLite, browse tables and run queries. Writes
  ask for a confirmation first. Settings > Passwords keeps logins and one-time codes encrypted.
- **Artifacts**, **Email**, **Issues**, **Scheduled** and **Memory** (Settings > Memory).
- **HUD**: Cmd+K > Full-screen HUD, or `/hud` in any message box.

## Troubleshooting

- **Pairing fails or the code is refused.** Codes work once and expire after 5 minutes: run
  `jarvis pair` again. Check the computer name on the pair screen is the one you expect.
- **The phone can't reach the computer.** Both must be on the same tailnet, and
  `tailscale serve --bg 7777` must be running on the computer. The pair screen tests the address and
  says what failed.
- **The microphone or camera does nothing.** Browsers allow them only over HTTPS: open the
  `https://<computer>.<tailnet>.ts.net` address, not `http://`.
- **No projects.** See step 5: **New project** in the app, or `jarvis workspace add <folder>`.
- **An approval disappeared.** It was denied when its timer ran out. Send a follow-up to try again.
- **"Another Jarvis is already running on this port" in the log.** A second `jarvis start` waits
  for the first to stop and then takes over. To run a second one on purpose, use
  `jarvis start --port 7780`. The log is `~/Library/Logs/jarvis.log` on macOS and
  `journalctl --user -u jarvis` on Linux.
- Anything else: `jarvis doctor` checks Node, the agents, Tailscale and the config.

## Where to go next

- [The jarvis command](/docs/cli): every command and option.
- [Daemon](/docs/daemon): the security model, configuration and the HTTP API.
- [Phone app](/docs/app): what each screen does.
- [Skills](/docs/skills): the skill pack the agents use.
