# Installation

superskill ships two ways from the same repo:

1. **An Agent Skill** - the folder `skills/superskill/` (a `SKILL.md` plus playbooks, templates, prompts and scripts). Any agent that reads `SKILL.md` folders can use it.
2. **A Claude Code plugin** - the skill **plus** four role subagents (`superskill-frontend`, `superskill-backend`, `superskill-marketing`, `superskill-reviewer`), a SessionStart reminder and an opt-in destructive-command guard.

Pick the plugin if you use Claude Code. Pick the skill for everything else.

## Quick reference

| Where | Command |
|---|---|
| Claude Code plugin (recommended) | `/plugin marketplace add yigitoo/superskill` then `/plugin install superskill@superskill` |
| Claude Code plugin, one step (2.1.275+) | `/plugin install superskill --marketplace yigitoo/superskill` |
| skills.sh CLI (Claude Code, Cursor, Codex, ...) | `npx skills add yigitoo/superskill` (add `-g` for all projects) |
| Claude Code, personal skill | `curl -fsSL https://raw.githubusercontent.com/yigitoo/superskill/main/install.sh \| bash` |
| ... plus the role agents | `... \| bash -s -- --agents` |
| Claude Code, per project (team) | `... \| bash -s -- --project --agents`, then commit `.claude/` |
| Any skills directory | `... \| bash -s -- --dir <path>` |
| Specific version | `... \| bash -s -- --ref v1.0.0` |
| Claude.ai / Claude Desktop | upload `superskill.skill` from [Releases](https://github.com/yigitoo/superskill/releases/latest) in your skill settings (where your plan allows custom skills) |
| Uninstall (script) | `... \| bash -s -- --uninstall` (repeat `--project` / `--dir` / `--agents-dir` if you used them) |
| Uninstall (plugin) | `/plugin uninstall superskill@superskill` |

## Where things land

| Install | Skill | Agents |
|---|---|---|
| Plugin | managed by Claude Code (plugin cache) | namespaced as `superskill:superskill-frontend`, ... |
| `install.sh` | `~/.claude/skills/superskill` | `~/.claude/agents/superskill-*.md` (with `--agents`) |
| `install.sh --project` | `.claude/skills/superskill` | `.claude/agents/superskill-*.md` (with `--agents`) |
| Codex CLI and other `.agents`-style tools | `~/.agents/skills/superskill` (check your tool's docs) or `npx skills add` | not applicable - superskill falls back to "wear each hat in turn" |

The agents read playbooks from the skill folder. `install.sh --agents` rewrites their paths to the folder it installed, so keep the skill and agents together.

## Manual install

```bash
git clone --depth 1 https://github.com/yigitoo/superskill.git /tmp/superskill
mkdir -p ~/.claude/skills ~/.claude/agents
cp -R /tmp/superskill/skills/superskill ~/.claude/skills/
# optional agents: point them at the installed skill
for f in /tmp/superskill/agents/*.md; do
  sed "s|\${CLAUDE_PLUGIN_ROOT}/skills/superskill|$HOME/.claude/skills/superskill|g" "$f" > ~/.claude/agents/$(basename "$f")
done
```

## Requirements

- The playbooks and templates have no dependencies.
- The scripts (`init`, `new`, `board`, `detect-stack`) and the plugin hooks need **Node.js 18+**.
- The installer needs `bash`, `tar`, and `curl` or `wget`.

## Verify

```bash
claude plugin validate /path/to/superskill            # if you cloned the repo
node ~/.claude/skills/superskill/scripts/detect-stack.mjs   # inside any project
```

Or ask your agent: *"What does the superskill skill do, and which playbooks does it have?"*

## Set up a project

Inside your project:

```bash
node ~/.claude/skills/superskill/scripts/init.mjs     # docs/superskill/ + .superskill/ (git-ignored)
```

The agent does this for you on the first M or L task. Have an existing docs layout? `init.mjs --dir docs/product` once; the other scripts follow.

## The destructive-command guard (opt-in)

Plugin users only. Off by default. When on, Bash commands such as `rm -rf` outside scratch folders, force-push, `git reset --hard`, `DROP TABLE`, `terraform destroy`, `kubectl delete` or `npm publish` make Claude Code ask you first. Turn it on with any of:

- the plugin option **destructive_guard**: `/plugin configure superskill@superskill` (or the `/config` panel),
- `export SUPERSKILL_GUARD=1` before starting Claude Code,
- an empty file `.superskill/guard` in the project.

It is pattern-based and best-effort. For hard stops, add permission deny rules to `.claude/settings.json`.

## Updating

- Plugin: `/plugin marketplace update superskill`, then update the plugin from `/plugin`.
- Script: re-run the same install command - it replaces the folder.
- skills.sh: `npx skills update` (or re-add).

## Works well with

- [yigitoo/ui-taste](https://github.com/yigitoo/ui-taste) - already embedded; install it separately only if you want UI taste without the rest of the team.
- [obra/superpowers](https://github.com/obra/superpowers) and [garrytan/gstack](https://github.com/garrytan/gstack) - superskill borrows from both (see [NOTICE.md](../NOTICE.md)). They can live side by side; when both trigger, let superskill route product work and use theirs for the steps you prefer.
