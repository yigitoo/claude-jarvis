# Same skills, any assistant

Part of `jarvis-mode`. The superskill skills are standard Agent Skills (a folder per skill with a `SKILL.md`), installed side by side so cross-references like `../superskill/templates/...` resolve. Repo-level instruction files point other assistants at them. The Jarvis daemon drives Claude Code, Codex, Gemini CLI and OpenCode through adapters (`AgentIdSchema` in `packages/protocol/src/index.ts`); a follow-up task must use the same agent as the original.

## Where each assistant finds skills

| Assistant | Skill locations | Repo instructions | Notes |
|---|---|---|---|
| **Claude Code** | `~/.claude/skills/<skill>` or `.claude/skills/<skill>`, or the plugin | `CLAUDE.md` | Subagents (`agents/superskill-*.md`) and hooks are Claude Code features; per-tool approvals relay to the phone |
| **Codex** | `.agents/skills` (scanned from the working directory up to the repo root) or `$HOME/.agents/skills` | `AGENTS.md` | Invoke with `/skills` or `$<skill-name>`, or let it pick by description |
| **Gemini CLI** | `.gemini/skills` or `~/.gemini/skills` (`.agents/skills` alias) | `GEMINI.md` | Skills may need enabling in settings depending on version - check `/skills` |
| **Cursor** | `.cursor/skills`, `.agents/skills`, `~/.cursor/skills`, `~/.agents/skills` (also loads Claude/Codex skill dirs) | `AGENTS.md` / project rules | |
| **OpenCode / others** | Their skills directory, or `npx skills add <repo>` | `AGENTS.md` | |

Skill directory conventions change between assistant versions; when one does not pick a skill up, check that assistant's current documentation for its skills path.

## How the Jarvis context arrives

| Agent | Mechanism | Approvals |
|---|---|---|
| Claude Code | Appended to the system prompt; jarvis MCP tools in-process | Per-tool approvals relayed to the phone (`supportsApprovals`) |
| Codex, Gemini CLI, OpenCode | `<jarvis_context>...</jarvis_context>` block prepended to the prompt; jarvis tools via `jarvis mcp` if registered | The daemon runs the agent in its safest non-interactive mode for the task mode; no per-tool relay |

The daemon's health endpoint reports per agent whether it `supportsApprovals` and `supportsResume`.

## Differences to handle

- **No subagents:** use `orchestrating-agents` "Without subagents": implement as the role, then review the diff as a separate explicit pass with `../superskill/prompts/reviewer.md`. Gates, ledger and rulings still apply; say in the summary that reviews were self-reviews.
- **No per-tool approval relay:** plan for fewer side effects. Prefer edits plus local tests; leave installs, pushes and network actions as follow-ups in the Digest with the exact command.
- **Brain access:** register `jarvis mcp` as an MCP server in each assistant, or call the `jarvis brain` CLI. Same files either way, so a decision recorded from Codex is found from Claude Code.
- **Paths:** skill-relative paths (`../superskill/scripts/board.mjs`) resolve against wherever that assistant installed the skills; resolve to absolute before running from the project root.
- **Tool names differ:** "Read/Write/Edit/Bash" are Claude Code names; map them to the assistant's equivalents. The process does not change.

## Red flags

- "This assistant has no subagents, so no review" - wear the reviewer hat; the review is still required.
- "No approvals here, so I can push" - no relay means fewer side effects, not more.
- A follow-up routed to a different agent than the original task - the session cannot resume there; start a fresh task with the ledger and brain as context.
