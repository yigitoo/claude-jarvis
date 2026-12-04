# Installation

This page covers installing the **superskill** skill, which lives in the [yigitoo/claude-jarvis](https://github.com/yigitoo/claude-jarvis) monorepo at `skills/superskill` and works on its own. To run the Jarvis daemon and phone app, see [apps/jarvis-daemon/README.md](../apps/jarvis-daemon/README.md) and [apps/jarvis-app/README.md](../apps/jarvis-app/README.md).

superskill is a standard [Agent Skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview): folders with a `SKILL.md` each, plus references, templates, prompts and scripts. Any agent that reads `SKILL.md` folders can use it. On Claude Code it also ships as a **plugin** that adds role subagents and a SessionStart hook.

## Quick reference

| Agent / tool | Command |
|---|---|
| skills.sh CLI (multi-agent) | `npx skills add yigitoo/claude-jarvis` |
| Claude Code plugin | `/plugin marketplace add yigitoo/claude-jarvis` then `/plugin install superskill@superskill` |
| Claude Code, personal | `curl -fsSL https://raw.githubusercontent.com/yigitoo/claude-jarvis/main/install.sh \| bash` |
| ... with role subagents | `... \| bash -s -- --agents` |
| Claude Code, project (team) | `... \| bash -s -- --project --agents` then commit `.claude/` |
| Any skills directory | `... \| bash -s -- --dir <path>` |
| Specific version | `... \| bash -s -- --ref v1.0.0` |
| Claude.ai / Desktop | upload `superskill.skill` from [Releases](https://github.com/yigitoo/claude-jarvis/releases/latest) |
| Uninstall | `... \| bash -s -- --uninstall` (add `--project` / `--dir` if you used them) |

## Which method should I use?

| You want | Use |
|---|---|
| Everything on Claude Code: skill + subagents + session reminder, easy updates | **Plugin** |
| The skill in every agent you have (Claude Code, Cursor, Codex, ...) | **skills.sh** (`npx skills add`) |
| The skill pinned in a repo so your team gets the same version | **install.sh `--project --agents`**, commit `.claude/` |
| No network tools, or an air-gapped machine | **Manual copy** from a clone or the release zip |

## Claude Code plugin

```text
/plugin marketplace add yigitoo/claude-jarvis
/plugin install superskill@superskill
```

The first command registers this repository as a marketplace (its `.claude-plugin/marketplace.json`); the second installs the `superskill` plugin from it. You get:

- the skill (`skills/superskill`),
- four subagents: `superskill-frontend`, `superskill-backend`, `superskill-marketing`, `superskill-reviewer` (`agents/`),
- a SessionStart hook that injects the full router skill at startup, after `/clear` and after compaction (`hooks/hooks.json`). Other assistants get no bootstrap hook: point their instruction file (`AGENTS.md`, `GEMINI.md`) at `skills/superskill/SKILL.md`. The destructive-command guard (`hooks/guard.mjs`) is on by default: it denies catastrophic Bash commands and asks before destructive ones. Set `SUPERSKILL_GUARD=off` to disable it; see [hooks/README.md](../hooks/README.md).

Update with `/plugin marketplace update superskill`, remove with `/plugin uninstall superskill@superskill`.

## install.sh

```bash
curl -fsSL https://raw.githubusercontent.com/yigitoo/claude-jarvis/main/install.sh | bash -s -- [flags]
```

| Flag | Effect |
|---|---|
| *(none)* | Install to `~/.claude/skills/superskill` |
| `--project` | Install to `./.claude/skills/superskill` (run it from your repo root) |
| `--dir <path>` | Install to `<path>/superskill`; agents go to `<path>/../agents` |
| `--agents` | Also copy `agents/superskill-*.md` into the same scope's `agents/` folder (`~/.claude/agents` or `./.claude/agents`) |
| `--ref <tag or branch>` | Download that ref instead of `main` |
| `--remote` | Download from GitHub even when run from a local clone |
| `--uninstall` | Remove the skill and `superskill-*.md` agents from the chosen scope |

Run from a local clone (`./install.sh`), the script installs the files you have checked out - handy for testing changes. Piped through `curl | bash`, it downloads the tarball for `--ref` from GitHub. It needs `bash`, `tar` and `curl` or `wget`. Re-running replaces the installed folder (that is how you update).

## Where skills live

| Agent | Personal | Project |
|---|---|---|
| Claude Code | `~/.claude/skills/superskill` (+ `~/.claude/agents/`) | `.claude/skills/superskill` (+ `.claude/agents/`) |
| Codex CLI and other `.agents`-style tools | `~/.agents/skills/superskill` (check your tool's docs) | `.agents/skills/superskill` |
| Cursor and others | use `npx skills add` - it knows each agent's layout | |

Subagents (`agents/*.md`) and hooks are Claude Code features. In other agents the skill still works: one agent plays each role in turn with the same work orders and gates.

## Manual install

```bash
git clone --depth 1 https://github.com/yigitoo/claude-jarvis.git /tmp/jarvis
mkdir -p ~/.claude/skills ~/.claude/agents
cp -R /tmp/jarvis/skills/* ~/.claude/skills/
cp /tmp/jarvis/agents/*.md ~/.claude/agents/          # optional
```

## Claude.ai and Claude Desktop

Download `superskill.skill` (a zip of `skills/superskill`) from the [latest release](https://github.com/yigitoo/claude-jarvis/releases/latest) and upload it in Claude's skill settings, where your plan allows custom skills. Scripts run only where the environment can execute Node; the skills and templates work everywhere.

## Verify

Ask your agent: *"What does the superskill skill do?"* - it should describe the PM-led studio. Then, inside a project:

```bash
node ~/.claude/skills/superskill/scripts/detect-stack.mjs   # stack report
node ~/.claude/skills/superskill/scripts/init.mjs           # creates docs/superskill/ and .superskill/
node ~/.claude/skills/superskill/scripts/board.mjs          # empty board, no errors
```

Requirements for scripts: Node 18+. The skill itself has no runtime dependencies.

## Updating and uninstalling

| Method | Update | Uninstall |
|---|---|---|
| Plugin | `/plugin marketplace update superskill` | `/plugin uninstall superskill@superskill` |
| skills.sh | `npx skills update` (or re-add) | `npx skills remove superskill` |
| install.sh | re-run the same command | same command + `--uninstall` |
| Manual | re-copy | delete the folder (and `superskill-*.md` agents) |

Avoid installing the same skill twice (for example plugin **and** `~/.claude/skills`): the agent may see two copies. Pick one method per scope.

## Local voice (Jarvis daemon)

The Jarvis daemon can transcribe speech on your own computer, offline, with whisper.cpp. This is optional and separate from the skill:

```bash
brew install whisper-cpp     # whisper-server
jarvis speech download       # pinned, sha256-checked Whisper large-v3-turbo + Silero VAD (~550 MB)
jarvis speech status
```

Details and settings: [apps/jarvis-daemon/README.md#local-voice](../apps/jarvis-daemon/README.md#local-voice).

## Works well with

- [yigitoo/ui-taste](https://github.com/yigitoo/ui-taste) is already included as the `ui-taste` skill (`skills/ui-taste/`); no separate install needed.
- Official library skills (shadcn/ui, Motion, Sonner, ...) complement the frontend module - see the ui-taste guide.
- [obra/superpowers](https://github.com/obra/superpowers) and [garrytan/gstack](https://github.com/garrytan/gstack) can be installed side by side; superskill adapts their process ideas, so you rarely need both for the same task. If both trigger, tell the agent which one to use.
