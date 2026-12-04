# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-04

### Added
- `skills/superskill/SKILL.md`: one entry skill - router, org chart, work sizing (XS-L), the 9-phase pipeline with gates A/B/C, work orders, discipline contract, red flags.
- PM playbooks: intake, discovery, PRD, prioritization, planning, multi-lens plan review, orchestration, delivery, metrics.
- Engineering playbooks: TDD, debugging, verification, code review panel, browser QA, git workflow.
- Backend playbooks (stack-agnostic): overview, stack selection, architecture, contract-first API design, data, security (OWASP Top 10:2025 + ASVS 5.0), operations (OpenTelemetry, SLOs, DORA).
- Frontend playbook plus the embedded [ui-taste](https://github.com/yigitoo/ui-taste) module for visual and motion judgment.
- Marketing playbooks: positioning, copywriting, launch, SEO, growth.
- 16 templates (brief, PRD, RFC, ADR, work order, report, OpenAPI contract, test plan, release notes, PR body, launch plan, positioning, copy deck, status report, ledger, retro) and 5 dispatch prompts.
- Zero-dependency scripts: `init.mjs`, `new.mjs`, `board.mjs`, `detect-stack.mjs`.
- Claude Code plugin: manifest, marketplace, four role agents, SessionStart reminder, opt-in destructive-command guard.
- `install.sh` with `--project`, `--dir`, `--agents`, `--ref`, `--uninstall`; CI checks and release packaging (`superskill.skill`).
- Docs (install, philosophy, workflow, FAQ) and an end-to-end example (Shiftly).

[Unreleased]: https://github.com/yigitoo/superskill/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/yigitoo/superskill/releases/tag/v1.0.0
