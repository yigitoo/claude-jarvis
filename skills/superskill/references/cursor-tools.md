# Cursor tool mapping

Skills in this pack name actions ("read a file", "dispatch a subagent", "create a todo"). Some older text uses Claude Code tool names (Read, Edit, Bash, Agent, TodoWrite). Cursor's agent exposes a Claude Code-compatible tool surface, so most names map one to one. This file maps names only. It changes no process, gate or autonomy rule: every skill applies exactly as written.

Trust the tool list you actually have over this table when they disagree.

| Action (Claude Code name) | Cursor |
|---|---|
| Read, create, edit a file | Cursor's file read and edit tools |
| Run a shell command (Bash) | Cursor's terminal tool |
| Search contents / names (Grep, Glob) | Cursor's codebase, grep and file search tools |
| Track steps (TodoWrite) | Cursor's todo list |
| Invoke a skill (Skill) | Open `<skill>/SKILL.md` from the skills directory, or let Cursor pick it by description |
| Dispatch a subagent (Agent, Task) | A subagent if your Cursor version offers one; otherwise the "Without subagents" path in `orchestrating-agents` |

## Notes

- **No subagent support.** Use the "Without subagents" path in `orchestrating-agents`. The review is still required.
- **Instruction file.** Cursor reads `AGENTS.md` and project rules.

## Where Cursor finds skills

`.cursor/skills/`, `.agents/skills/`, `~/.cursor/skills/` or `~/.agents/skills/`; it also loads Claude Code and Codex skill directories. Install every pack folder side by side so `../<skill>/` links resolve.
