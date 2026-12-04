# Codex tool mapping

Skills in this pack name actions ("read a file", "dispatch a subagent", "create a todo"). Some older text uses Claude Code tool names (Read, Edit, Bash, Agent, TodoWrite). On Codex, use the equivalents below. This file maps names only. It changes no process, gate or autonomy rule: every skill applies exactly as written.

Trust the tool list you actually have over this table when they disagree. Tool names change between Codex versions.

| Action (Claude Code name) | Codex equivalent |
|---|---|
| Read a file (Read) | Read it through the shell tool (`cat`, `sed -n`) |
| Create or edit a file (Write, Edit) | `apply_patch` |
| Run a shell command (Bash) | the shell tool |
| Search contents or names (Grep, Glob) | `rg` / `rg --files` through the shell tool |
| Track steps (TodoWrite) | `update_plan` |
| Invoke a skill (Skill) | `$<skill-name>` or `/skills`; Codex also picks skills by description |
| Dispatch a subagent (Agent, Task) | `spawn_agent` (needs `multi_agent = true` under `[features]` in `~/.codex/config.toml`); `wait_agent` to collect, `followup_task` to resume the same agent |
| Several independent subagents | several `spawn_agent` calls before waiting |

## Notes

- **Model per dispatch.** Set the model (and reasoning effort) on every `spawn_agent` call, as `orchestrating-agents` requires. An omitted model inherits the session's model.
- **No subagent support.** Use the "Without subagents" path in `orchestrating-agents`. The review is still required.
- **Instruction file.** Codex reads `AGENTS.md`.

## Where Codex finds skills

`.agents/skills/` (scanned from the working directory up to the repo root) or `~/.agents/skills/`. Install every pack folder side by side so `../<skill>/` links resolve. Check the current Codex documentation when a skill is not picked up; skill paths change between versions.
