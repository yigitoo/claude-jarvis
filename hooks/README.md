# superskill hooks

Two hook scripts ship with the plugin. Both are plain Node (>= 18), no dependencies, and work on macOS, Linux and Windows.

| Script | Event | Enabled by default? | What it does |
|---|---|---|---|
| `session-start.mjs` | `SessionStart` (`startup`, `clear`, `compact`) | Yes, via `hooks.json` when the plugin is enabled | Injects the full router skill (`skills/superskill/SKILL.md`, read relative to the script) into Claude's context, plus the router folder path and the role subagent names. Runs again after `/clear` and compaction. |
| `guard.mjs` | `PreToolUse` on `Bash` | **No - opt-in** | Stops a short list of destructive commands: blocks the catastrophic ones, asks you to confirm the risky ones. |

`hooks.json` uses the plugin hook format (`{"hooks": {...}}`) and runs `node "${CLAUDE_PLUGIN_ROOT}/hooks/session-start.mjs"`. Claude Code merges plugin hooks with your user and project hooks.

## The destructive-command guard (opt-in)

Adapted from the idea behind garrytan/gstack `/careful` and `/guard` (MIT). It reads the hook input JSON on stdin (`tool_name`, `tool_input.command`, `cwd`) and, when a command matches, prints a PreToolUse decision:

```json
{"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "ask", "permissionDecisionReason": "superskill guard: git reset --hard (discards uncommitted changes irreversibly). ..."}}
```

`deny` prevents the call; `ask` shows you a confirmation prompt. When nothing matches it prints nothing and exits 0, so the normal permission flow applies. If the input is not valid JSON or the script fails, it exits 0 silently (fails open) - it never breaks a session.

### What it catches

| Decision (default mode) | Pattern |
|---|---|
| deny | `rm -r`/`-rf` on `/`, `/*`, `~`, `~/`, `$HOME`, `/home`, `/Users`, `/root`; `rm --no-preserve-root` |
| deny | `chmod -R 777` (or `a+rwx`) on `/` or the home directory |
| deny | `mkfs*`, `dd of=/dev/sd*` (and nvme/disk/vd...) |
| ask | `rm -rf *`, `rm -rf .`, `rm -rf ..` (whole working directory) |
| ask | `git push --force` / `-f` / `--force-with-lease` / `+refspec` to `main` or `master`, or with no refspec while the current branch is `main`/`master` |
| ask | `git reset --hard`; `git clean -f` with `-d`, `-x` or `-X` |
| ask | `DROP TABLE`, `DROP DATABASE`, `DROP SCHEMA`, `TRUNCATE` anywhere in the command (e.g. `psql -c "..."`) |
| ask | `kubectl delete ...`; `terraform destroy` / `terraform apply -destroy` (also `tofu`, `terragrunt`) |

It looks through `&&`, `;`, `|`, `$( )` and backticks, and ignores leading `sudo`, `env`, `VAR=value` prefixes. It is a seatbelt for common footguns, not a sandbox: an obfuscated command can get past it. For hard guarantees use permission deny rules (`permissions.deny`, e.g. `"Bash(terraform destroy *)"`) or sandboxing.

### Modes

Set `SUPERSKILL_GUARD` in the environment Claude Code runs in (or in `env` in `settings.json`):

| Value | Behavior |
|---|---|
| `tiered` (default) | catastrophic -> deny, risky -> ask |
| `ask` | every match asks |
| `deny` | every match is denied |
| `off` | disabled |

### Enable it

Plugin hooks can only be switched on by editing the plugin itself, so the guard is enabled from your own settings. Copy the script to a stable path, then register it.

**For one project** (commit it so the whole team gets it):

```bash
mkdir -p .claude/hooks
cp <superskill plugin or repo>/hooks/guard.mjs .claude/hooks/superskill-guard.mjs
```

`.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/superskill-guard.mjs\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

**For every project** (just you): copy it to `~/.claude/hooks/superskill-guard.mjs` and put the same block in `~/.claude/settings.json` with `"command": "node ~/.claude/hooks/superskill-guard.mjs"`.

If the file already has a `hooks` object, add the `PreToolUse` entry to it rather than replacing it. Run `/hooks` in Claude Code to confirm it is registered.

### Test it

```bash
node hooks/guard.mjs --test "git push --force origin main"      # prints the decision JSON
node hooks/guard.mjs --test "npm test"                           # allow (no decision)
echo '{"tool_name":"Bash","tool_input":{"command":"rm -rf ~"}}' | node hooks/guard.mjs
```

## References

- Hooks reference (input JSON, `permissionDecision`, exit codes): https://code.claude.com/docs/en/hooks
- Plugin layout (`hooks/hooks.json`, `${CLAUDE_PLUGIN_ROOT}`): https://code.claude.com/docs/en/plugins-reference
