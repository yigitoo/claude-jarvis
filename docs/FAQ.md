# FAQ

**What is superskill, in one sentence?**
One agent skill that runs a whole product team: a PM lead that writes PRDs, API contracts and work orders, then directs frontend (with ui-taste), backend and marketing to industry standards, with TDD, independent review and verification gates.

**Do I need the Claude Code plugin, or is the skill enough?**
The skill is enough. Everything that matters - playbooks, templates, prompts, scripts - lives in `skills/superskill/`. The plugin adds conveniences: four ready-made role agents (`superskill-frontend`, `superskill-backend`, `superskill-marketing`, `superskill-reviewer`), a short SessionStart reminder, and the opt-in destructive-command guard. Without the plugin, the PM dispatches general-purpose agents with the role prompts in `prompts/`. Install options: [INSTALL.md](INSTALL.md).

**Does it work outside Claude Code - Cursor, Codex, other agents?**
Yes. It is a standard `SKILL.md` skill, so any agent that loads skills can use it (for example via `npx skills add yigitoo/superskill`, or by copying the folder into the agent's skills directory). Agents without subagents run the same process inline: one model wears each hat in turn, with the same documents and gates. The plugin-specific parts (agents, hooks) are Claude Code only.

**Does it work in Claude.ai or Claude Desktop?**
Yes, as an uploaded skill where your plan allows custom skills - download `superskill.skill` from the latest GitHub release. Scripts need a code-execution environment; the playbooks and templates work anywhere.

**How much context does it cost?**
Little by default. Only `SKILL.md` (a router, about 150 lines) loads when the skill triggers. Playbooks, templates and prompts are opened on demand - a bug fix reads two playbooks, not thirty. The plugin's SessionStart hook adds a few lines, not the skill. See [PHILOSOPHY.md](PHILOSOPHY.md#keep-passive-context-small).

**My backend is Go / Python / Rust / Java / Elixir. Does it still fit?**
Yes - the backend is deliberately stack-agnostic. Playbooks are principles plus decision matrices (contract-first APIs, RFC 9457 errors, expand/contract migrations, OWASP Top 10:2025 mapped to ASVS 5.0, OpenTelemetry, SLOs). Examples lean TypeScript, but `detect-stack.mjs` recognises Node/TS, Go, Python, Rust, JVM, Elixir, Ruby, PHP and .NET projects, and your stack always wins. For greenfield projects, [stack-selection.md](../skills/superskill/playbooks/backend/stack-selection.md) helps you choose and record the choice in an ADR.

**My frontend is not React.**
The frontend playbook (architecture, data fetching from the contract, forms, WCAG 2.2 AA, Core Web Vitals budgets, testing) is framework-agnostic. The embedded ui-taste module is React/Next.js-first for library choices, but its taste, motion and review guidance applies everywhere.

**Do I have to write a PRD for everything?**
No. Work is sized XS/S/M/L and ceremony scales with it: XS is "just do it and prove it", S is a short brief in chat, M gets a PRD-lite, L gets the full pipeline. You can always say "skip the PRD" - the PM will note it as a ruling and keep the evidence rules, which never scale down.

**Will it keep asking me questions?**
Mostly before Gate A (understanding the *why*), and then at the gates. Gate B batches every taste decision into one message of at most about seven items. After you approve a plan, the PM makes logged rulings instead of asking, and stops only for irreversible or destructive actions, security-sensitive actions, publishing/pushing/spending, or a plan that turned out to be broken.

**I already have a docs folder / my own ADRs / an OpenAPI spec.**
Keep them. Existing specs become the contract and existing ADRs stay where they are. To put the superskill workspace somewhere else, run `node <skill-dir>/scripts/init.mjs --dir docs/product` once; the choice is saved in `.superskill/config.json` and `new.mjs` and `board.mjs` follow it.

**What gets committed and what does not?**
`docs/superskill/` (brief, PRDs, RFCs, ADRs, contracts, work orders, marketing, releases) is the product's source of truth and is committed. `.superskill/` (ledger, agent reports, review packages, config) is scratch and is added to `.gitignore` by `init.mjs`.

**How do I turn the destructive-command guard on?**
It is off by default. Turn it on with any of: the plugin option `destructive_guard` (`/plugin configure superskill@superskill`, or the `/config` panel), the environment variable `SUPERSKILL_GUARD=1`, or an empty file `.superskill/guard` in the project. When on, Bash commands such as recursive deletes outside scratch folders, force-pushes, `git reset --hard`, `DROP TABLE`, database resets, `terraform destroy` or `npm publish` get an "ask" decision with the reason, so you confirm them. It is pattern-based and best-effort; for a hard stop, add permission deny rules in your Claude Code settings.

**Can I use it together with superpowers, gstack or ui-taste?**
Yes, but you rarely need to. superskill adapts the process ideas it borrows from [superpowers](https://github.com/obra/superpowers) and [gstack](https://github.com/garrytan/gstack) (credited in [NOTICE.md](../NOTICE.md)), and embeds [ui-taste](https://github.com/yigitoo/ui-taste) as its frontend design module. If you install them side by side, expect overlapping triggers; tell the agent which one leads ("use superskill") and it will route accordingly. The standalone ui-taste repo stays the place where ui-taste itself evolves.

**Can I use it in Turkish (or any other language)?**
Yes. Talk to the agent in Turkish; it will reply in Turkish. The playbooks are in English, and by default documents follow the language of the project - ask for "PRD'yi Turkce yaz" and it will. Keep code identifiers, copy-deck keys and commit messages consistent with your repo's conventions.

**How do the agents know what to build without me pasting everything?**
Work orders are files that point at the PRD section, the frozen contract and the copy deck by path. A dispatched agent reads exactly what its work order names - nothing more - and reports back with a status (`DONE`, `DONE_WITH_CONCERNS`, `BLOCKED`, `NEEDS_CONTEXT`), files changed and command output as evidence.

**What happens after a /clear or context compaction mid-build?**
Nothing is lost. The PM keeps the ledger (`.superskill/ledger.md`) up to date after every state change and work-order statuses live in their frontmatter. On resume it reads the ledger, `git log` and `board.mjs`, and continues from the first unfinished work order.

**Can I use the board in CI?**
Yes. `node <skill-dir>/scripts/board.mjs --check` exits 1 on unknown dependencies, cycles, duplicate IDs or invalid status/role/priority values; `--json` gives machine-readable output.

**How do I update or uninstall?**
Update by re-running the same install command (the installer replaces the existing copy), update the marketplace from the `/plugin` menu for the plugin, or `npx skills` for the skills CLI. Uninstall with the installer's `--uninstall` flag, `/plugin uninstall superskill`, or by deleting the `superskill` skill folder. Your project's `docs/superskill/` is never touched. Details: [INSTALL.md](INSTALL.md).

**Something in a playbook is outdated or wrong.**
Please open an issue or a PR - see [CONTRIBUTING.md](../CONTRIBUTING.md). Standards cited in the playbooks were verified when written, and the playbooks tell the agent to re-check current sources rather than trust memory.
