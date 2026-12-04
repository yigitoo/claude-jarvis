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

Deny is the default. Allow needs a hold. Requests nobody answers are denied after 10 minutes.

## Where to go next

- [The jarvis command](/docs/cli): every command and option.
- [Daemon](/docs/daemon): the security model, configuration and the HTTP API.
- [Phone app](/docs/app): what each screen does.
- [Skills](/docs/skills): the skill pack the agents use.
