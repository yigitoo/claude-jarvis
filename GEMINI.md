# GEMINI.md (same as AGENTS.md)

Instructions for any coding agent (Codex, OpenCode, Gemini CLI, Cursor, Claude Code) working in a project that uses **superskill**.

1. For product or software work, load `skills/superskill/SKILL.md` (or the installed copy at `~/.claude/skills/superskill/SKILL.md` / `.claude/skills/superskill/SKILL.md`) and follow its router: size the work, open the named playbook, then act.
2. Paths inside the skill are relative to the skill directory (`playbooks/...`, `templates/...`, `scripts/...`).
3. Evidence before claims: run the command that proves a result before saying it is done (`playbooks/engineering/verification.md`).
4. If a Jarvis brain is configured (`jarvis mcp` MCP server or the `jarvis brain` CLI), search it before asking the user for context and write decisions back to it.

## Working on this repository itself

- Monorepo (npm workspaces): `packages/protocol` (frozen wire contract - additive changes only), `apps/jarvis-daemon`, `apps/jarvis-app`, `skills/superskill`.
- Checks: `npm install && npm run typecheck && npm test && npm run build`, plus `node scripts/check-links.mjs`.
- Skill files use plain ASCII punctuation. Conventional Commits.
