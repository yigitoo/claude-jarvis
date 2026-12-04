# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Nothing is tagged yet. The first release will be `v1.0.0`.

### Added

- **superskill skill pack** - 47 sibling skills (`skills/<name>/SKILL.md`, superpowers style) behind the `superskill` router:
  - PM: `product-intake`, `product-discovery`, `writing-prds`, `prioritizing-work`, `writing-plans`, `plan-review`, `orchestrating-agents`, `shipping-releases`, `product-metrics`, `jarvis-mode`.
  - Engineering: `test-driven-development`, `systematic-debugging`, `verification-before-completion`, `code-review`, `browser-qa`, `git-workflow`, `clean-code`, `performance-optimization`, `writing-skills`.
  - Frontend: `ui-taste` (v1.1 anti-slop catalog, design-system directions, `slop-scan`), `frontend-architecture`, `mobile-and-pwa`.
  - Backend: `choosing-a-stack`, `backend-architecture`, `api-design`, `data-modeling`, `security-hardening`, `threat-modeling`, `scalability`, `operations-sre`, `building-ai-features`.
  - Marketing: `positioning`, `copywriting`, `launch-planning`, `seo`, `growth-experiments`, `content-and-social`.
  - Learning and thinking: `tutoring`, `math-reasoning`, `reading-papers`, `ml-research` (runnable DQN), `rapid-prototyping`, `deep-research`, `data-analysis`, `explaining-visually`, `philosophical-dialogue`.
- Shared templates, role prompts and zero-dependency scripts (`init`, `new`, `board`, `detect-stack`) in `skills/superskill/`.
- `scripts/check-skills.mjs` pack linter; `install.sh` installs and uninstalls the whole pack.
- Claude Code plugin: role subagents, a SessionStart router reminder, and a destructive-command guard that is on by default (`SUPERSKILL_GUARD=off` disables it). The guard parses every command in a chain (`&&`, `;`, pipes, `sudo`, `xargs`, `bash -c`, `eval`, subshells), has deny/ask/allow tiers, a scratch allowlist and additive project patterns, and is covered by `hooks/guard.test.mjs`.
- `packages/protocol` - frozen v1 wire contract (zod) for pairing, devices, workspaces, tasks, approvals, events, brain, attachments, actions, gestures and artifacts.
- `apps/jarvis-daemon` - local service on 127.0.0.1 with QR pairing, hashed device tokens, rate limits, audit log, SSE with replay, a per-workspace task queue, agent adapters (Claude Code SDK, Codex, Gemini CLI, OpenCode), risk-classified phone approvals (high risk is never remembered), Markdown brain plus `jarvis mcp`, computer-defined actions, and live artifacts.
- `apps/jarvis-app` - installable PWA: voice with a wake word, text commands, live task stream, approval cards, live artifact panel (markdown, table, Vega-Lite chart, sandboxed HTML), actions, camera with on-device gesture bindings, brain search, and a `/hud` route for the Mac shell.
- `apps/jarvis-desktop` - Tauri v2 shell for macOS and Linux: menu bar, Option+Space HUD, native notifications, Dock badge, launch at login.
- Docs: README, PLAN (ultraplan), ADR-0001..0006, INSTALL, PHILOSOPHY, WORKFLOW, FAQ, `examples/saas-waitlist`, and screenshots.
- CI: skill-pack, installer, link and slop-scan checks, plus workspace typecheck and tests. Release workflows package the skills (`<skill>.skill`, `superskill-pack.zip`) and the desktop app.

[Unreleased]: https://github.com/yigitoo/claude-jarvis/commits/main
