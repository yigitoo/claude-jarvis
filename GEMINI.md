# GEMINI.md (same as AGENTS.md)

Instructions for any coding agent (Codex, OpenCode, Gemini CLI, Cursor, Claude Code) working in a project that uses **superskill**.

1. For product or software work, load `skills/superskill/SKILL.md` (or the installed copy at `~/.claude/skills/superskill/SKILL.md` / `.claude/skills/superskill/SKILL.md`) and follow it: check for a skill before any response, open the skill whose description matches (fallback table: `skills/superskill/references/routing.md`), size the work (`skills/superskill/references/operating-model.md`), then act.
2. The pack is a set of sibling skill folders (`skills/<name>/SKILL.md`); `superskill` is the router and holds shared `templates/`, `prompts/`, `scripts/` and `references/`. Tool-name maps for Codex, Gemini CLI, OpenCode and Cursor are in `skills/superskill/references/<harness>-tools.md`.
3. Evidence before claims: run the command that proves a result before saying it is done (`verification-before-completion`).
4. If a Jarvis brain is configured (`jarvis mcp` MCP server or the `jarvis brain` CLI), search it before asking the user for context and write decisions back to it.

## Working on this repository itself

- Monorepo (npm workspaces): `packages/protocol` (frozen wire contract - additive changes only), `apps/jarvis-daemon`, `apps/jarvis-app`, `skills/superskill`.
- Checks: `npm install && npm run typecheck && npm test && npm run build`, plus `node scripts/check-links.mjs`.
- Skill files use plain ASCII punctuation. Conventional Commits.
- Skill checks: `node scripts/check-skills.mjs` (descriptions, sizes, stale paths, routing coverage) and `node --test 'skills/**/*.test.mjs'`. Principles: [ETHOS.md](ETHOS.md).
