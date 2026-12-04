# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-04

### Added

- `skills/superskill/SKILL.md`: one entry skill - router, org chart, XS/S/M/L sizing, 9-phase pipeline with Gates A/B/C, work-order model, discipline contract, workspace layout, red flags.
- PM playbooks: intake, discovery, PRD, prioritization, planning, plan review (multi-lens), orchestration (subagent per work order, ledger, review loop, rulings), delivery, metrics.
- Engineering playbooks for every discipline: TDD, systematic debugging, verification before completion, code review panel, real-browser QA, git workflow.
- Frontend playbook (architecture, contract-driven data fetching, Core Web Vitals budgets, WCAG 2.2 AA, testing, i18n) with the embedded [ui-taste](https://github.com/yigitoo/ui-taste) design module.
- Stack-agnostic backend playbooks: overview, stack selection, architecture, contract-first API design (OpenAPI 3.1/3.2, RFC 9457), data, security (OWASP Top 10:2025, ASVS 5.0), operations (OpenTelemetry, SLOs, DORA).
- Marketing playbooks: positioning, copywriting, launch, SEO, growth.
- Templates: brief, PRD, RFC, ADR, work order, report, OpenAPI contract, test plan, release notes, PR body, launch plan, positioning, copy deck, status report, ledger, retro.
- Role prompts for subagents: frontend, backend and marketing implementers, reviewer, plan reviewer.
- Zero-dependency Node scripts: `init.mjs`, `new.mjs`, `board.mjs` (kanban, dependency and cycle checks), `detect-stack.mjs`.
- Claude Code plugin: `.claude-plugin/plugin.json` and `marketplace.json`, role subagents in `agents/`, SessionStart reminder and opt-in destructive-command guard in `hooks/`.
- `install.sh` (personal, project or custom directory; `--agents`, `--ref`, `--uninstall`; works via `curl | bash` and from a local clone).
- Docs: README, INSTALL, PHILOSOPHY, WORKFLOW, FAQ; end-to-end example `examples/saas-waitlist`.
- Jarvis monorepo (npm workspaces): `packages/protocol` (frozen v1 wire contract), `apps/jarvis-daemon` (local service: pairing, workspaces, task queue, agent adapters, approvals, Markdown brain + MCP server) and `apps/jarvis-app` (installable PWA: voice/text commands, live task stream, approvals, brain search) - first cut.
- CI: skill checks, script syntax, JSON/YAML validity, internal link check, board run on the example, workspace typecheck and tests; release workflow that attaches `superskill.skill`.

[Unreleased]: https://github.com/yigitoo/jarvis/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/yigitoo/jarvis/releases/tag/v1.0.0
