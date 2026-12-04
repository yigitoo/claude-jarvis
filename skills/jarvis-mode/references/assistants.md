# Jarvis across agents

Part of `jarvis-mode`. The Jarvis daemon drives Claude Code, Codex, Gemini CLI and OpenCode through adapters (`AgentIdSchema` in `packages/protocol/src/index.ts`). This page covers only what changes when the daemon is the one driving. A follow-up task must use the same agent as the original.

Tool names and skill locations per harness are in the neutral maps, which apply with or without Jarvis: `../../superskill/references/codex-tools.md`, `gemini-tools.md`, `opencode-tools.md`, `cursor-tools.md` in the same folder. Those maps set no autonomy rules, and neither does this page outside a Jarvis task.

## How the Jarvis context arrives

| Agent | Mechanism | Approvals |
|---|---|---|
| Claude Code | Appended to the system prompt; jarvis MCP tools in-process | Per-tool approvals relayed to the phone (`supportsApprovals`) |
| Codex, Gemini CLI, OpenCode | `<jarvis_context>...</jarvis_context>` block prepended to the prompt; jarvis tools via `jarvis mcp` if registered | The daemon runs the agent in its safest non-interactive mode for the task mode; no per-tool relay |

The daemon's health endpoint reports per agent whether it `supportsApprovals` and `supportsResume`.

## Differences to handle in a Jarvis task

- **No subagents:** use `orchestrating-agents` "Without subagents": implement as the role, then review the diff as a separate explicit pass with `../superskill/prompts/reviewer.md`. Gates, ledger and rulings still apply; say in the summary that reviews were self-reviews.
- **No per-tool approval relay:** plan for fewer side effects. Prefer edits plus local tests; leave installs, pushes and network actions as follow-ups in the Digest with the exact command.
- **Brain access:** register `jarvis mcp` as an MCP server in each assistant, or call the `jarvis brain` CLI. Same files either way, so a decision recorded from Codex is found from Claude Code.
- **Paths:** skill-relative paths (`../superskill/scripts/board.mjs`) resolve against wherever that assistant installed the skills; resolve to absolute before running from the project root.

## Red flags

- "This assistant has no subagents, so no review" - wear the reviewer hat; the review is still required.
- "No approvals here, so I can push" - no relay means fewer side effects, not more.
- A follow-up routed to a different agent than the original task - the session cannot resume there; start a fresh task with the ledger and brain as context.
