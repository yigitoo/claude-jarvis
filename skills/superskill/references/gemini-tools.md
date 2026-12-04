# Gemini CLI tool mapping

Skills in this pack name actions ("read a file", "dispatch a subagent", "create a todo"). Some older text uses Claude Code tool names (Read, Edit, Bash, Agent, TodoWrite). On Gemini CLI, use the equivalents below. This file maps names only. It changes no process, gate or autonomy rule: every skill applies exactly as written.

Trust the tool list you actually have over this table when they disagree.

| Action (Claude Code name) | Gemini CLI equivalent |
|---|---|
| Read a file (Read) | `read_file` (`read_many_files` for several) |
| Create a file (Write) | `write_file` |
| Edit a file (Edit) | `replace` |
| Run a shell command (Bash) | `run_shell_command` |
| Search contents (Grep) | `grep_search` |
| Find files by name (Glob) | `glob` |
| List a directory (LS) | `list_directory` |
| Fetch a URL / search the web | `web_fetch` / `google_web_search` |
| Track steps (TodoWrite) | `write_todos` |
| Invoke a skill (Skill) | `activate_skill` |
| Dispatch a subagent (Agent, Task) | `invoke_agent` with `agent_name: "generalist"` and the filled prompt from `../superskill/prompts/` |
| Several independent subagents | several `invoke_agent` calls in one response |

## Notes

- **Filled prompts.** Fill every `{{PLACEHOLDER}}` in a `prompts/*.md` template before passing it to `invoke_agent`.
- **No subagent support.** Use the "Without subagents" path in `orchestrating-agents`. The review is still required.
- **Instruction file.** Gemini CLI reads `GEMINI.md`.

## Where Gemini CLI finds skills

`.gemini/skills/` or `~/.gemini/skills/`, with `.agents/skills/` as an alias. Skills may need enabling in settings depending on the version; check `/skills`. Install every pack folder side by side so `../<skill>/` links resolve.
