# FAQ

## Jarvis

**What is the difference between Jarvis and superskill?**
superskill is the method: one agent skill that runs a product studio inside your coding agent. Jarvis is the reach: a daemon on your computer and a phone app that send tasks to that agent, stream progress and route risky steps to you for approval. superskill works without Jarvis; Jarvis uses superskill in every workspace.

**Does Jarvis expose my computer to the internet?**
No. The daemon binds to 127.0.0.1. Your phone reaches it only over your own Tailscale tailnet (`tailscale serve`), with a per-device token from QR pairing. See the security model in [PLAN.md](PLAN.md).

**Which coding agents does Jarvis drive?**
Claude Code, Codex CLI, Gemini CLI and OpenCode, through adapters - see [apps/jarvis-daemon/README.md](../apps/jarvis-daemon/README.md) for the current status of each.

## superskill

**Is this one skill or many?**
One. You install and invoke a single skill, `superskill`. Its `SKILL.md` is a short bootstrap; 46 sibling skills load on demand when their description matches. On Claude Code it is also packaged as a plugin that adds four role subagents and a SessionStart hook.

**Will it make my small tasks slow and bureaucratic?**
No - that is what sizing is for. XS (one obvious change) gets no documents: fix, test, report. S gets a few lines in chat. The full PRD -> contract -> work orders pipeline is for M and L work. If it ever over-processes, say "this is XS" and it will drop the ceremony.

**Do I need subagents?**
No. With Claude Code subagents, each work order runs in a fresh agent with only the context it needs, and reviews are independent. Without them, one agent plays each role in turn using the same work orders, gates and evidence rules. The results are better with subagents, but the process is the same.

**How often will it interrupt me?**
At three gates on M/L work: approve the PRD (A), approve the design and contract (B), approve the release (C). Between gates it makes logged rulings instead of asking. It always stops for destructive or irreversible actions, security-sensitive actions, and anything that publishes, pushes or spends money outside your workspace.

**What does it write into my repository?**
`docs/superskill/` (brief, PRDs, RFCs, ADRs, contracts, work orders, marketing docs, release notes) - meant to be committed. `.superskill/` (ledger, reports, review packages) - scratch, added to `.gitignore` by `init.mjs`. If your project already has a docs layout, pass `--dir` or tell the PM where things go.

**Which stacks does the backend support?**
It is stack-agnostic: principles, checklists and decision matrices (TypeScript/Node, Go, Python, Rust, Java/Kotlin, Elixir; relational and other databases; hosting options). Examples lean TypeScript where code helps. `detect-stack.mjs` reads your project so the agent follows what you already use. Its default for a new project is boring, well-known technology.

**Which frontend frameworks?**
The architecture, accessibility, performance and testing guidance is framework-agnostic. The embedded ui-taste module is React-centric for component libraries (shadcn/ui, Radix, Motion, ...), but its taste, motion and review rules apply anywhere.

**Does the marketing part post things for me?**
No. Marketing writes positioning, a copy deck, SEO and analytics plans and a launch plan with a T-minus checklist. Posting, emailing or spending is a publish action - the PM brings it to you.

**Can I use it with obra/superpowers or gstack installed?**
Yes. superskill adapts their process ideas into a product-studio model, so for one task you usually want only one of them. If more than one triggers, tell the agent which to use. Credits and license texts: [NOTICE.md](../NOTICE.md).

**How do I see the state of a project?**
`node <skill-dir>/scripts/board.mjs` prints a kanban of work orders, flags unknown dependencies and cycles, and lists what is ready to start. `--json` for tooling. Or ask the PM for a status report.

**What if a work order is wrong after the contract is frozen?**
The implementer reports `NEEDS_CONTEXT` or `BLOCKED` instead of improvising. The PM makes a ruling (or, if it changes scope materially, brings it back to you), updates the work order and, if needed, the contract with a version note. See [WORKFLOW.md](WORKFLOW.md).

**Does it work in Claude.ai / Claude Desktop?**
Yes, upload `superskill.skill` from the releases page where your plan allows custom skills. Scripts run only where the environment can execute Node; the skills and templates work everywhere.

**Can I use it commercially?**
Yes. superskill is MIT. Adapted material from superpowers and gstack is MIT as well. UI libraries recommended by the frontend module keep their own licenses; the ui-taste licensing reference flags the ones with restrictions.

**The standards it cites look outdated.**
Open an issue or PR with a link to the source - see [CONTRIBUTING.md](../CONTRIBUTING.md). The skills name versions on purpose so they can be checked.
