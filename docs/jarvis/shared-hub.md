# A shared Jarvis hub

One Jarvis on a server (axion-prod) that two people use from all their devices over Tailscale.
Each person has their own chats, memory, artifacts, email and devices; projects are shared only
when their owner turns sharing on, and the Hub page holds what someone chose to share.

## What is whose

| Data | Kept in | Who sees it |
| --- | --- | --- |
| Chats, approvals, schedules, to-dos, devices | `~/.jarvis/jarvis.db` (SQLite, WAL) | The owner only. Another user's id answers 404, never 403. |
| Projects | `jarvis.db` (members) + `config.json` | Their members. Project settings > Shared with. |
| Memory | `~/.jarvis/brain/users/<id>/` | The owner. |
| Team memory (`team/...` pages) | `~/.jarvis/brain/team/` | Everyone. "Save this to shared memory" writes here and notifies the others at once. |
| Artifacts | `~/.jarvis/artifacts/` (owner in `jarvis.db`) | The owner, unless shared to the Hub. |
| Hub items, activity feed | `jarvis.db` + `~/.jarvis/hub/<id>/` for files | Everyone. Only the sharer can take an item off. |
| Profile pictures | `~/.jarvis/avatars/<id>` | Everyone. |
| Email accounts, outbox, templates | `email.json` with `userId` per item | The owner. |

The first start of this version moves the old single-user data in: JSON files are imported into
`jarvis.db` and renamed `*.migrated` (never deleted), and the brain moves to
`brain/users/yigit/`. Running it again changes nothing.

Needs Node.js 22.13 or newer (`node:sqlite`).

## Live updates and offline

- Lists refresh by themselves: the daemon sends a `changed` event (tasks, projects, memory,
  email, devices, the Hub...) only to the users it concerns; the app refetches.
- Offline, the app shows what it last loaded (kept per device for 7 days, cleared on sign-out)
  and nothing is edited. A message sent while offline stays in the box as a draft and goes out
  by itself when the connection is back (same idempotency key, so never twice).

## Adding the second person's devices

On any of your devices: Settings > Devices > Pair a new device gives a one-time code and link
that sign the new device in as **you**. For the other person's first device, run on the server:

```bash
jarvis pair --user efe
```

After that they pair their other devices from their own Settings. The account row at the
bottom left of the sidebar shows who a device belongs to; Sign out there revokes its token.

## Backup (recommended, not installed)

`jarvis.db` is the part that changes all the time. [Litestream](https://litestream.io)
replicates it to Cloudflare R2 continuously, with a weekly snapshot kept for four weeks. Put
the R2 keys in `~/.jarvis/r2.env` (mode 600) as `LITESTREAM_ACCESS_KEY_ID` and
`LITESTREAM_SECRET_ACCESS_KEY`, then `/etc/litestream.yml`:

```yaml
dbs:
  - path: /home/<user>/.jarvis/jarvis.db
    replicas:
      - type: s3
        bucket: jarvis-backup
        path: jarvis.db
        endpoint: https://<account-id>.r2.cloudflarestorage.com
        region: auto
        snapshot-interval: 168h
        retention: 672h
```

Run it with the keys from that file (systemd `EnvironmentFile=/home/<user>/.jarvis/r2.env`).
Restore with `litestream restore -o jarvis.db s3://jarvis-backup/jarvis.db`.

Litestream covers only the database. The files next to it (`brain/`, `artifacts/`, `hub/`,
`avatars/`, `config.json`, `email.json`) need a weekly copy too, for example a systemd timer
running `rclone sync ~/.jarvis r2:jarvis-backup/files --exclude 'jarvis.db*' --exclude 'models/**' --exclude 'repos/**'`.
`email.secrets.json` holds mail passwords: leave it out, or encrypt it (an rclone `crypt` remote).

## Where this differs from the plan

- Email stays in its JSON files, with an owner on each account, outbox item and template,
  instead of moving into SQLite.
- App settings (theme, sidebar, chat text) stay on each device, not on the hub.
- Artifact, Hub and memory content stays as files on disk; the database holds who owns them.
- Logs: Settings > Logs shows the daemon's last 1000 lines (kept in memory, secrets redacted);
  the full log is in journald (server) or `~/Library/Logs/jarvis.log` (Mac).

## Later

- A runner on each person's computer that connects out to the hub over a WebSocket, so the hub
  can run tasks on a laptop that has no open port.
- Litestream and the file backup above, once the R2 bucket exists.
