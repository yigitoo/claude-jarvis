# Jarvis on your own server

Run Jarvis on a VPS and use it from your computer or phone. Nothing on the server listens on a
public address: Jarvis binds to `127.0.0.1`, and you reach it through SSH with the key you already
use. Anyone without that key sees no open port.

## Three ways to use a server

| You want to | Use |
| --- | --- |
| Work on a folder on the server, with Jarvis running on your Mac | The app's **Local › VPS** chip (Settings › Environments). The agent runs on the server over SSH; approvals come to your phone. |
| Run Jarvis itself on the server and open its app here | `jarvis connect <host>` |
| Give the server's Jarvis a job from a terminal | `jarvis run --on <host> "..."` |

## Install on the server (once)

```bash
ssh my-vps
```

Then, on the server:

```bash
curl -fsSL https://jarvis.yigito.com/install.sh | sh
```

```bash
jarvis setup
```

`jarvis setup` checks Node.js and git, installs Claude Code (sign in when asked), lets you allow
project folders, and adds a systemd user service so Jarvis keeps running. To keep it running
after you log out:

```bash
loginctl enable-linger "$USER"
```

Do not start it with `--lan` on a server: that binds every interface over plain HTTP.

## Open the server's Jarvis on your computer

```bash
jarvis connect my-vps
```

This asks the server for a one-time pairing code over SSH, opens a tunnel from
`127.0.0.1:17777` here to `127.0.0.1:7777` there, and opens the app already pairing. Keep it
running while you use it; Ctrl-C closes the tunnel. Next time, `jarvis connect my-vps` again
and open `http://127.0.0.1:17777` (the browser stays paired).

For your phone, install Tailscale on the server and use `tailscale serve`, as on a Mac: the
traffic stays inside your tailnet.

## Run a task over SSH

```bash
jarvis run --on my-vps --mode build -p api "update the dependencies and run the tests"
```

The task runs in the server's Jarvis with the same rules as one from the phone. Risky steps
(installs, pushes, deletes, anything outside the project) stop and ask `Allow this? [y/N]` in
your terminal. Ctrl-C cancels the task. `--no-wait` starts it and returns; follow it in the app.

On the server itself, `jarvis run "..."` does the same without `--on`.

## What protects you

- Jarvis listens on `127.0.0.1` only. The SSH tunnel and `ssh` itself are the only ways in.
- The admin API used by `jarvis run` answers only on loopback, never through a proxy, and only
  with the secret in `~/.jarvis/admin.secret` (readable by your user alone).
- Paired devices hold their own token; `jarvis devices revoke <id>` signs one out.
- Mode and risk rules apply to every task, whoever started it. Emails always need your approval.
- Use SSH keys and turn off password login on the server (`PasswordAuthentication no`).
