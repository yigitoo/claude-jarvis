# OpenCode tool mapping

Skills in this pack name actions ("read a file", "dispatch a subagent", "create a todo"). Some older text uses Claude Code tool names (Read, Edit, Bash, Agent, TodoWrite). On OpenCode, use the equivalents below. This file maps names only. It changes no process, gate or autonomy rule: every skill applies exactly as written.

OpenCode 1.x and 2.x expose different built-in tools. Trust the tool list you actually have over this table when they disagree.

| Action (Claude Code name) | OpenCode 1.x | OpenCode 2.x |
|---|---|---|
| Read a file (Read) | `read` | `read` |
| Create or edit a file (Write, Edit) | `apply_patch` | `patch` when available, else `write` / `edit` |
| Run a shell command (Bash) | `bash` | `shell` |
| Search contents / names (Grep, Glob) | `grep`, `glob` | `grep`, `glob` |
| Fetch a URL | `webfetch` | `webfetch` (`websearch` to search) |
| Track steps (TodoWrite) | `todowrite` | no todo tool: keep the step list in a Markdown file |
| Invoke a skill (Skill) | `skill` with the bare skill name | `skill` with the bare skill id |
| Dispatch a subagent (Agent, Task) | `task` with `subagent_type: "general"` | `subagent` with `agent: "general"`; pass `sessionID` to continue one |

## Notes

- **Bare names.** Drop any `superskill:` prefix when loading a skill (`superskill:code-review` -> `code-review`).
- **No subagent support.** Use the "Without subagents" path in `orchestrating-agents`. The review is still required.
- **Instruction file.** OpenCode reads `AGENTS.md`.

## Where OpenCode finds skills

Its skills directory, or `npx skills add <repo>`. Install every pack folder side by side so `../<skill>/` links resolve.
