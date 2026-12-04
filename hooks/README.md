# superskill hooks

Two hook scripts ship with the plugin. Both are plain Node (>= 18), no dependencies, and work on macOS, Linux and Windows.

| Script | Event | Enabled by default? | What it does |
|---|---|---|---|
| `session-start.mjs` | `SessionStart` (`startup`, `clear`, `compact`) | Yes, via `hooks.json` when the plugin is enabled | Injects the full router skill (`skills/superskill/SKILL.md`, read relative to the script) into Claude's context, plus the router folder path and the role subagent names. Runs again after `/clear` and compaction. |
| `guard.mjs` | `PreToolUse` on `Bash` | Yes, via `hooks.json`; `SUPERSKILL_GUARD=off` disables it | Checks every Bash command before it runs: blocks the catastrophic ones, asks you to confirm the destructive ones, stays silent otherwise. |

`hooks.json` uses the plugin hook format (`{"hooks": {...}}`) and runs `node "${CLAUDE_PLUGIN_ROOT}/hooks/<script>.mjs"`. Claude Code merges plugin hooks with your user and project hooks.

## The destructive-command guard

Adapted from garrytan/gstack `/careful` and `/guard` (MIT). It reads the hook input JSON on stdin (`tool_name`, `tool_input.command`, `cwd`) and, when a command matches, prints a PreToolUse decision:

```json
{"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "ask", "permissionDecisionReason": "superskill guard: git reset --hard (discards uncommitted changes irreversibly). ..."}}
```

`deny` prevents the call; `ask` shows you a confirmation prompt. When nothing matches it prints nothing and exits 0, so the normal permission flow applies. If the input is not valid JSON or the script fails, it exits 0 silently (fails open) - it never breaks a session.

### How it reads a command

A small shell lexer (quotes, escapes, `$'...'`, here-docs, redirections) splits the command into simple commands across `&&`, `||`, `;`, `|`, newlines, `( )` subshells, `$( )`, backticks and `<( )`. Each one is checked on its own after stripping wrappers (`sudo`, `doas`, `env` incl. `env -S`, `xargs`, `timeout`, `nice`, `nohup`, `command`, `exec`, `npx`, `pnpm dlx`, `bundle exec`, `uv run`, `VAR=value` ...). `bash`/`sh`/`zsh -c "<script>"` and `eval` are parsed again, recursively. `cd` is followed, so `cd /tmp && rm -rf x` is judged as `/tmp/x`, and a `cd` inside `( )` does not leak out. Text that is only printed or searched (`echo "rm -rf ~"`, `grep "DROP TABLE"`, a here-doc fed to `cat`, a commit message) is not a command and never matches.

### What it catches

| Decision (default mode) | Pattern |
|---|---|
| deny | Recursive delete (`rm -r`, `find -delete`/`-exec rm`, `rsync --delete`, `shred`) of `/`, `~`, `$HOME`, an ancestor of home (`/home`, `/Users`), a system folder (`/usr`, `/etc`, ...) or `~/.ssh`-style folders; `rm --no-preserve-root` |
| deny | Disk wipes: `dd of=/dev/sd*` (and `disk`, `nvme`, ...), `mkfs*`, `wipefs`, `blkdiscard`, `diskutil eraseDisk`, `> /dev/sda`, `tee /dev/sda`, `shred /dev/...`; `chmod -R 777 /` |
| deny | Force-push (`-f`, `--force`, `+ref`) to `main`, `master` or the remote default branch (`git symbolic-ref refs/remotes/origin/HEAD`), named or as the current branch; `--force --all` |
| ask | Recursive delete of anything that is not scratch (see below), e.g. `rm -rf src`, `rm -rf ~/projects`, `find . -delete`; any delete outside the working directory (`rm ~/notes.txt`); deletes through an unknown variable (`rm -rf $DIR/`) or a path containing `..`; `xargs rm -r` |
| ask | `rsync --delete` to a non-scratch or remote destination; `shred`; `unlink` outside cwd |
| ask | Git that loses work: `reset --hard`, `checkout -- <paths>`, `checkout -f`/`.`, `switch --discard-changes`, `restore` (not `--staged` alone), `clean -f`, `stash drop`/`clear`, `branch -D`, `worktree remove --force` |
| ask | Git that rewrites or deletes remote history: `push --force` to any other branch, `--force-with-lease` to the default branch, `push --delete`, `push origin :ref`, `--mirror`, `--prune`, `filter-branch`, `filter-repo`, BFG, `reflog expire --expire=now`, `update-ref -d` |
| ask | Databases: `dropdb`, `redis-cli FLUSHALL`/`FLUSHDB`, `prisma migrate reset`, `prisma db push --accept-data-loss`, `rails db:drop`/`reset`, `manage.py flush`, `supabase db reset`, `alembic downgrade base`; and SQL run by a client (`psql`, `mysql`, `sqlite3`, `mongosh`, ..., or `node -e`/`python -c`): `DROP TABLE`/`DATABASE`/`SCHEMA`, `TRUNCATE`, `DELETE FROM` without `WHERE` |
| ask | Cloud and clusters: `aws s3 rm --recursive`, `s3 rb`, `s3 sync --delete`, `aws ... delete-*`/`terminate-*`; `gcloud`/`az`/`doctl`/`fly ... delete`; `terraform`/`tofu`/`pulumi destroy`; `kubectl delete`; `helm uninstall`; `gh repo delete`; `heroku pg:reset` (dry runs are allowed) |
| ask | Containers: `docker ... prune`, `docker rm -f`, `docker volume rm`, `docker compose down -v` (also `podman`) |

**Scratch allowlist** - a delete never asks when every target is scratch: build output under the working directory (`node_modules`, `dist`, `build`, `.next`, `target`, `coverage`, `.turbo`, `.cache`, `__pycache__`, ...), anything under `/tmp/`, `/var/tmp/` or `$TMPDIR/`, a variable assigned from `mktemp` (`d=$(mktemp -d) && rm -rf "$d"`), or `~/.cache/...`. A path containing `..` is never scratch. Deleting a single file inside the working directory (`rm src/old.ts`) is allowed; `--force-with-lease` to a feature branch is allowed.

It is a seatbelt for common footguns, not a sandbox: a command built at runtime (`$cmd`, a script file, `make clean`) can get past it. For hard guarantees use permission deny rules (`permissions.deny`, e.g. `"Bash(terraform destroy *)"`) or sandboxing.

### Modes and turning it off

Set `SUPERSKILL_GUARD` in the environment Claude Code runs in (or in `env` in `settings.json`):

| Value | Behavior |
|---|---|
| `tiered` (default) | catastrophic -> deny, risky -> ask |
| `ask` | every match asks |
| `deny` | every match is denied |
| `off` | disabled - the escape hatch |

```json
{ "env": { "SUPERSKILL_GUARD": "off" } }
```

### Project patterns (additive only)

Add your own rules, one JavaScript regex per line (`#` comments allowed), in `.claude/superskill-guard-patterns.txt` (project; `$CLAUDE_PROJECT_DIR` or the session cwd) or `~/.claude/superskill-guard-patterns.txt` (you). A line asks by default; prefix it with `deny:` to block. Each regex is tested against the whole command. Patterns can only ADD decisions - they never suppress or weaken a built-in rule. Invalid lines are skipped.

```text
# .claude/superskill-guard-patterns.txt
vercel .*--prod
deny: ^npm publish
```

### Without the plugin

If you use the skills without the plugin, copy the script and register it yourself in `.claude/settings.json` (project) or `~/.claude/settings.json` (you):

```bash
mkdir -p .claude/hooks && cp <superskill repo>/hooks/guard.mjs .claude/hooks/superskill-guard.mjs
```

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash",
        "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/superskill-guard.mjs\"", "timeout": 10 }] }
    ]
  }
}
```

Do not register it twice (plugin plus a copy): both would run. Run `/hooks` in Claude Code to see what is registered.

### Test it

```bash
node --test hooks/guard.test.mjs                                 # must-deny / must-ask / must-allow tables
node hooks/guard.mjs --test "git push --force origin main"       # prints the decision JSON
node hooks/guard.mjs --test "npm test"                           # allow (no decision)
echo '{"tool_name":"Bash","tool_input":{"command":"rm -rf ~"}}' | node hooks/guard.mjs
```

## References

- Hooks reference (input JSON, `permissionDecision`, exit codes): https://code.claude.com/docs/en/hooks
- Plugin layout (`hooks/hooks.json`, `${CLAUDE_PLUGIN_ROOT}`): https://code.claude.com/docs/en/plugins-reference
