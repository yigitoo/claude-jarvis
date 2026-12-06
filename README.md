<div align="center">

<img src="apps/jarvis-desktop/assets/icon-1024.png" alt="Jarvis icon: a dot-matrix j with one ember dot" width="88" height="88">

# Jarvis

### A real-life JARVIS for builders.

Say it to your phone. Your computer's coding agent runs it as a **product studio** -
it plans, designs against a taste checklist, builds backends to OWASP/ASVS checklists, ships and markets -
and asks you only for the decisions that matter.

[![License: MIT](https://img.shields.io/badge/license-MIT-black.svg?style=flat-square)](LICENSE)
[![Status: pre-release](https://img.shields.io/badge/status-pre--release-black?style=flat-square)](CHANGELOG.md)
[![Agent Skill](https://img.shields.io/badge/agent%20skill-superskill-black?style=flat-square)](skills/superskill/SKILL.md)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-black?style=flat-square)](.claude-plugin/plugin.json)
[![Agents](https://img.shields.io/badge/agents-Claude%20Code%20%7C%20Codex%20%7C%20Gemini%20CLI%20%7C%20OpenCode-black?style=flat-square)](#architecture)

[What it is](#what-it-is) · [Demo (illustrative)](#a-60-second-session) · [Architecture](#architecture) · [superskill](#the-superskill-skill) · [Install](#install-the-skill) · [Jarvis quick start](#jarvis-quick-start) · [Security](#security-model) · [Docs](docs/) · [Türkçe](#türkçe-özet)

</div>

---

## Install it with your coding agent

Paste this into Claude Code (or Codex, Gemini CLI, OpenCode) on the computer that has your code:

```text
Install Jarvis (github.com/yigitoo/claude-jarvis) on this computer and set it up for me.

1. Read the installer before running it: https://jarvis.yigito.com/install.sh
   (if that URL is not live yet, clone https://github.com/yigitoo/claude-jarvis and use site/install.sh).
   Run it with --no-onboard. Never use sudo, never run it as root.
2. Ask me these questions in chat, one message, then apply my answers:
   - What should Jarvis call me?                 -> jarvis config set user.name "<name>"
   - Which project folders may it use?           -> jarvis workspace add <path> --name "<name>" (each)
   - Default coding agent? -> jarvis config set defaultAgent claude-code|codex|gemini|opencode
   - Dictation language (tr, en, auto)?          -> jarvis config set speech.language <code>
   - Local speech-to-text now? (whisper, ~200 MB-570 MB download)
                                                 -> jarvis speech download, then jarvis speech status
   - Install the superskill skill pack into ~/.claude/skills? -> jarvis setup --step skills --yes
   - Start Jarvis at login?                      -> jarvis setup --step service --yes
3. Phone access: check `tailscale status`. If it is installed and logged in, show me
   `tailscale serve --bg 7777` and run it only after I say yes. Never use `tailscale funnel`.
4. Run `jarvis doctor` and fix what it reports, asking me before anything that needs my password.
5. Tell me to run `jarvis pair` in my own terminal and scan the QR code with my phone
   (the QR needs a real terminal). Finish with what was set up, what was skipped, and what needs me.
```

Prefer to answer the questions yourself? `curl -fsSL https://jarvis.yigito.com/install.sh | sh` runs the same installer, then the interactive `jarvis setup` wizard.

An illustrative flow, not a recorded run:

```text
You (on the train, to your phone):  "Add a referral leaderboard to the waitlist app. Keep it calm."

Jarvis (on your computer):  picks up the task in ~/code/lineup -> superskill PM sizes it M
                            -> PRD-lite + contract change -> plan review -> card on your phone: "Approve scope?"
                            -> backend ∥ frontend ∥ marketing work orders, test-first
                            -> independent review, axe + Core Web Vitals + OWASP checks
                            -> card on your phone: "git push to origin/feature/leaderboard?"  [Approve]
                            -> PR with its evidence receipt, release notes, a launch post draft
```

## What it is

Coding agents are strong, but they live in a terminal on one machine, they code before they understand, their UIs look like every other AI demo, and they leave security, scale and marketing to luck. The agent is not the bottleneck - **process, taste, guardrails, memory and reach** are. Jarvis supplies all five.

It is one monorepo with five parts:

| Part | What it does |
|---|---|
| **[`skills/`](#the-superskill-skill)** - the method | The superskill pack: 63 agent skills behind one router. A PM lead directs Frontend (with [ui-taste](https://github.com/yigitoo/ui-taste)), Backend, Marketing and QA through PRDs, API contracts, work orders and evidence gates - and the same pack tutors, checks math, reads papers, runs ML experiments and argues philosophy. Works on its own - install it in any agent. |
| **[`apps/jarvis-daemon`](apps/jarvis-daemon/README.md)** - the hands | A local service on your computer. Runs Claude Code, Codex, Gemini CLI or OpenCode headless through adapters, queues tasks per workspace, classifies risk, asks for approvals, keeps a Markdown **brain** shared with every assistant over MCP. |
| **[`apps/jarvis-app`](apps/jarvis-app/README.md)** - the voice and eyes | An installable PWA for phone and desktop: voice or text commands with a wake word, live task stream, approval cards, brain search, camera with on-device hand-gesture bindings ("thumbs up -> open Spotify"), and a live artifact panel where reports, tables, charts and pages the agent makes appear instantly. |
| **[`apps/jarvis-desktop`](apps/jarvis-desktop/README.md)** - the Mac face | A Tauri v2 shell for macOS (and Linux): native window, menu-bar HUD, global shortcut, notifications, launch at login. |
| **[`apps/jarvis-android`](apps/jarvis-android/README.md)** - the Android app | An installable APK around the same app with real notifications over your tailnet (no cloud push): approval requests with Allow / Deny on the notification, finished and failed tasks. |
| **`packages/protocol`** - the contract | The frozen wire contract (zod schemas + routes) between app and daemon. |

**Assistant-agnostic:** the daemon treats agents as swappable workers, and the brain is reachable from any MCP client. **Local-first:** your code, tasks and brain stay on your machine; the phone reaches it over your own tailnet.

## A 60-second session

An illustrative, condensed transcript, written by hand to show the flow: it is not a recorded run, and every number in it is an example, not a measurement. The full artifacts it produces are in [examples/saas-waitlist](examples/saas-waitlist/). A second worked example (shift swapping for hourly teams) is in [examples/shiftly](examples/shiftly/), and a prompt cookbook in [examples/prompts.md](examples/prompts.md).

```text
You: Jarvis, in a new workspace: I want a hosted waitlist for indie makers.
     People sign up, share a referral link, and move up the list.

PM:  Using superskill: Full pipeline (size L) - intake first.
     Greenfield. One question at a time:
     1. Who is the first customer: a maker launching a side project,
        or a startup with a team?
You: Solo makers, pre-launch.
PM:  2. What has to be true in 30 days for this to be worth it?
You: 50 makers using it, and their waitlists actually convert.
PM:  3. Challenge: "waitlist builder" is crowded. The sharper product is
        "the waitlist that tells you who will actually buy": confirmed
        emails + referral depth as an intent signal. Take it?
You: Yes.
PM:  Approaches: (A) hosted page + embeddable form [recommended],
     (B) API-only, (C) no-code plugin.
     PRD goals: 50 active waitlists, >= 60% signup->confirmed,
     p95 signup < 300 ms.
     -- GATE A: approve the PRD? --                   [phone card: Approve]

PM:  Backend drafted the OpenAPI 3.1 contract (RFC 9457 errors, idempotent,
     enumeration-safe signup) and ADR-0001 (modular monolith + Postgres +
     outbox). Plan review, four lenses: 1 scope cut (CSV export),
     2 edge cases added (duplicate email, self-referral).
     -- GATE B: freeze the contract and plan? --      [phone card: Approve]

PM:  5 work orders. Dispatching in parallel: WO-0001 (backend),
     WO-0003 (frontend, mocks from contract), WO-0004 (marketing)...
BE:  WO-0001 DONE - 14 tests red->green, contract tests pass.
FE:  WO-0003 DONE_WITH_CONCERNS - copy keys pending WO-0004.
PM:  Ruling: FE swaps placeholders for copy-deck keys.
     Cost if wrong: one string PR.
Rev: WO-0001: email normalized after the uniqueness check in one path.
     Fix loop 1/5... fixed, with a regression test.
QA:  WO-0005: e2e green, axe 0 violations (WCAG 2.2 AA),
     OWASP Top 10:2025 pass, LCP 1.4 s / INP 90 ms / CLS 0.01.
PM:  -- GATE C: ship v0.1.0? --                       [phone card: Approve]
PM:  Release notes + tag v0.1.0. Launch plan ready for you to post.
     Watching: activation, signup->confirmed, referral K-factor.
     Retro in 14 days. Decisions saved to the brain.
```

## Architecture

```mermaid
flowchart LR
    Phone["Jarvis app (PWA)<br/>phone / desktop<br/>voice · tasks · approvals · brain"] -- "HTTPS over your tailnet<br/>device bearer token" --> Serve["tailscale serve"]
    Serve --> D["jarvis daemon<br/>127.0.0.1:7777"]
    D --> Q["Task queue<br/>(per workspace)"]
    Q --> A{"Agent adapters"}
    A --> CC["Claude Code"]
    A --> CX["Codex CLI"]
    A --> GM["Gemini CLI"]
    A --> OC["OpenCode"]
    CC & CX & GM & OC --> S["Workspace repo<br/>+ superskill studio"]
    D <--> B[("Brain<br/>Markdown pages")]
    B <-- "jarvis mcp" --> M["Any MCP client"]
    D -- "live events · approval requests" --> Phone
```

- The daemon listens on **127.0.0.1 only**. Remote access is exclusively through `tailscale serve` (valid HTTPS, which PWAs and the microphone need). No public ports, no relay server.
- Tasks run in a mode - **ask** (read-only), **plan** (writes only `docs/superskill/**`), **build** (full, with approvals) - inside allow-listed workspaces.
- Risky steps (pushes, deletes, secrets, network, installs) become **approval cards** on your phone; no answer means deny.
- The **brain** (idea from [garrytan/gbrain](https://github.com/garrytan/gbrain)) is plain Markdown with frontmatter and `[[wikilinks]]`: task digests and decisions are written automatically and fed into new tasks, for every assistant.

Full plan, decisions and roadmap: [docs/PLAN.md](docs/PLAN.md).

---

## The superskill skill

> superskill is the studio inside Jarvis - and a standalone agent skill. You can install it in Claude Code, Codex, Cursor or any `SKILL.md` agent without the daemon or the app.

AI coding agents can write code. What they lack is a **studio**: someone who asks *why* before *how*, writes down what "done" means, keeps the frontend and backend building against the same contract, refuses to call anything finished without proof, and remembers that someone has to *sell* the thing.

- **One entry point, many disciplines.** You talk to one skill. Behind it, a router sends the task to the right one of 63 focused skills - PM, engineering, frontend, backend, marketing and learning - each loaded only when needed.
- **Orders are files, not chat.** Every task is a work order with Given/When/Then acceptance criteria, a contract to build against and a Definition of Done. They survive context loss and can be handed to any agent.
- **Contracts before code.** Frontend mocks from a frozen OpenAPI contract while backend implements it. No drift.
- **Evidence before claims.** No "done", "fixed" or "passing" without the command output that proves it, in this session.
- **Ceremony scales.** Work is sized XS / S / M / L and only pays for the process it needs. A typo gets fixed; a new product gets the pipeline.
- **Rulings, not stalls.** After you approve the plan, the PM decides ambiguities itself and logs them. It stops only for irreversible, security-sensitive, publishing/spending or truly broken-plan moments.
- **Taste and safety checklists by default.** ui-taste gives the UI a design-engineering checklist and a slop scan; the backend checks against OWASP Top 10:2025 and ASVS 5.0 and starts boring. These are checklists the agent follows, not measured outcomes.
- **Not yet measured.** The skills are written from published practice (see Credits), not from our own trials. Skill evals - pressure scenarios with and without each skill - are being built in `evals/` and `tests/`; until they report, treat every "the skill makes the agent do X" as a design intent. See [ETHOS.md](ETHOS.md).
- **Marketing is a discipline.** Positioning starts at discovery; the copy deck feeds the frontend; the launch plan ships with the release.

### The org chart

```mermaid
flowchart TD
    U([You - the founder]) -->|idea, approvals at gates| PM
    PM["PM (lead)<br/>brief · PRD · metrics · work orders · rulings"]
    PM -->|work orders| FE["Frontend<br/>UX · UI · a11y · perf<br/>+ ui-taste"]
    PM -->|work orders| BE["Backend<br/>domain · API contract · data<br/>security · ops"]
    PM -->|work orders| MKT["Marketing<br/>positioning · copy deck<br/>launch · SEO · growth"]
    FE -->|reports| QA
    BE -->|reports| QA
    MKT -->|reports| QA
    QA["QA / Review<br/>spec + quality review · tests<br/>release readiness"] -->|verdicts + evidence| PM
    BE -. frozen contract .-> FE
    MKT -. copy deck .-> FE
```

| Role | Owns | Produces |
|---|---|---|
| **PM (lead)** | Problem, scope, priorities, sequencing, acceptance | Brief, PRD, metrics plan, work orders, status, release notes |
| **Frontend** | UX, UI, client state, accessibility, performance | Screens, components, client tests, visual checks |
| **Backend** | Domain, data, APIs, auth, security, operations | OpenAPI contract, services, migrations, tests, runbooks |
| **Marketing** | Positioning, messaging, launch, growth | Positioning doc, copy deck, launch plan, SEO/analytics plan |
| **QA / Review** | Independent verification | Review verdicts, test reports, release readiness |

With subagents (Claude Code), each discipline runs as its own agent with a fresh context per work order. Without them, one agent wears each hat in turn - same documents, same gates.

### The pipeline

```mermaid
flowchart LR
    I[0 Intake] --> D[1 Discover] --> DF[2 Define<br/>PRD]
    DF --> GA{{"Gate A<br/>you approve the PRD"}}
    GA --> DS[3 Design<br/>contract · ADRs]
    DS --> GB{{"Gate B<br/>plan review +<br/>contract freeze"}}
    GB --> P[4 Plan<br/>work orders]
    P --> B1[5 Build: Frontend]
    P --> B2[5 Build: Backend]
    P --> B3[5 Build: Marketing]
    B1 & B2 & B3 --> V[6 Verify<br/>review · QA · evidence]
    V --> GC{{"Gate C<br/>release readiness"}}
    GC --> L[7 Launch] --> LR[8 Learn<br/>metrics · retro]
    LR -.next bet.-> I
```

Gates are where **you** decide (in Jarvis, as phone cards). Between gates the PM decides and logs a ruling (`what - why - cost if wrong`).

### Sizing - ceremony that earns its place

| Size | Signals | Artifacts | Gates |
|---|---|---|---|
| **XS** | One file, obvious change | None - do it, test it, say what you did | Verification |
| **S** | A few files, one discipline | 5-10 line brief in chat; work order optional | Verification + self-review |
| **M** | Feature across FE + BE, new endpoint or screen | PRD-lite, contract, 2-8 work orders | A, B, C |
| **L** | New product / MVP, launch | Full PRD, RFC/ADRs, contract, work orders, launch plan | A, B, C + marketing review |

### Work orders

The PM gives orders as files in `docs/superskill/work-orders/`:

```markdown
---
id: WO-0003
title: Waitlist page and signup form
role: frontend
status: done
priority: P0
size: M
depends_on: []
prd: docs/superskill/prd/waitlist-mvp.md#us-1
contract: docs/superskill/contracts/waitlist-mvp.openapi.yaml
owner: superskill-frontend
---
## Goal        one sentence, user-visible outcome
## Why         link to the PRD section
## Contract    endpoints, types, copy keys consumed and produced
## Acceptance  Given / When / Then, testable
## Out of scope · Definition of Done · Test plan
```

Every report ends with one status: **DONE**, **DONE_WITH_CONCERNS**, **BLOCKED** or **NEEDS_CONTEXT**. The reviewer does not trust the report - it reads the diff and re-runs the checks. Full lifecycle: [docs/WORKFLOW.md](docs/WORKFLOW.md).

### What's inside - a skill for everything

`skills/` is a pack of 63 sibling skills in the [obra/superpowers](https://github.com/obra/superpowers) style: each is a folder with a `SKILL.md` (frontmatter `name` + a "Use when..." description), optional `references/`, `scripts/` and `templates/`. The `superskill` router names the one to open; `node scripts/check-skills.mjs` keeps the pack consistent in CI.

| Area | Skills |
|---|---|
| Router | `superskill` - rules, sizing, pipeline, role table, red flags; shared `templates/`, `prompts/`, `scripts/` |
| Product (PM) | `product-intake` · `product-discovery` · `writing-prds` · `prioritizing-work` · `writing-plans` · `plan-review` · `orchestrating-agents` · `shipping-releases` · `product-metrics` · `jarvis-mode` |
| Engineering discipline | `test-driven-development` · `systematic-debugging` · `verification-before-completion` · `code-review` · `browser-qa` · `git-workflow` · `clean-code` · `performance-optimization` · `writing-skills` |
| Frontend | `ui-taste` (anti-slop design engineering, slop-scan) · `frontend-architecture` · `mobile-and-pwa` |
| Motion and polish (routed from `ui-taste`; adapted from [emilkowalski/skills](https://github.com/emilkowalski/skills), MIT) | `animate` · `choreograph` · `gestures` · `review-animations` · `improve-animations` · `find-animation-opportunities` · `remove-animations` · `animation-performance` · `fix-layout-shift` · `break-ui` · `prototype` · `pick-ui-library` · `learn-taste` · `design-engineering` · `apple-design` · `animation-vocabulary` |
| Backend | `choosing-a-stack` · `backend-architecture` · `api-design` · `data-modeling` · `security-hardening` · `threat-modeling` · `scalability` · `operations-sre` · `building-ai-features` |
| Marketing | `positioning` · `copywriting` · `launch-planning` · `seo` · `growth-experiments` · `content-and-social` |
| Learning and thinking | `tutoring` (incl. accounting, stats, linear algebra, calculus, ML/RL foundations, Anki export) · `math-reasoning` · `reading-papers` · `ml-research` (runnable DQN) · `rapid-prototyping` · `deep-research` · `data-analysis` · `explaining-visually` (charts, diagrams, Jarvis artifacts) · `philosophical-dialogue` |

```text
skills/
├── superskill/                 # router + templates/ · prompts/ · scripts/ (init · new · board · detect-stack)
├── <skill>/SKILL.md            # one folder per skill, references/ and scripts/ where useful
agents/                         # superskill-{frontend,backend,marketing,reviewer}.md subagents
hooks/                          # SessionStart injects the full router SKILL.md; destructive-command guard (on by default)
.claude-plugin/                 # plugin.json + marketplace.json
scripts/check-skills.mjs        # pack linter (frontmatter, trigger-only descriptions, sizes, links, stale paths, routing coverage)
```

Progressive disclosure: the agent loads the router and pulls one skill only when the task needs it. A bug fix reads two files, not forty.

In a project, superskill keeps its source of truth next to your code:

```text
docs/superskill/            # committed
  brief.md  prd/  rfc/  adr/  contracts/  work-orders/  marketing/  releases/
.superskill/                # git-ignored scratch: ledger.md, reports/, review packages
```

### Install the skill

**Any agent that supports skills (skills.sh CLI)**
```bash
npx skills add yigitoo/claude-jarvis
```

**Claude Code plugin (skill + role subagents + SessionStart hook + destructive-command guard)**
```text
/plugin marketplace add yigitoo/claude-jarvis
/plugin install superskill@superskill
```

The plugin turns on a `PreToolUse` guard for Bash ([hooks/README.md](hooks/README.md)). It denies catastrophic commands (recursive delete of `/` or home, disk wipes, a force-push to the default branch) and asks before risky ones (deletes outside scratch paths, `reset --hard`, `branch -D`, `dropdb`, `DELETE FROM` without `WHERE`, cloud deletes, `docker system prune`). Set `SUPERSKILL_GUARD=off` to disable it.

**Claude Code - one-liner (personal, every project)**
```bash
curl -fsSL https://raw.githubusercontent.com/yigitoo/claude-jarvis/main/install.sh | bash
# with the frontend/backend/marketing/reviewer subagents:
curl -fsSL https://raw.githubusercontent.com/yigitoo/claude-jarvis/main/install.sh | bash -s -- --agents
# per project (commit .claude/ so your team gets it):
curl -fsSL https://raw.githubusercontent.com/yigitoo/claude-jarvis/main/install.sh | bash -s -- --project --agents
```

**Manual**
```bash
git clone --depth 1 https://github.com/yigitoo/claude-jarvis.git
cp -R claude-jarvis/skills/* ~/.claude/skills/                    # or .claude/skills/ in your repo
cp claude-jarvis/agents/*.md ~/.claude/agents/                     # optional role subagents
```

**Claude.ai / Claude Desktop** - download `superskill-pack.zip` (or a single `<skill>.skill`) from the [latest release](https://github.com/yigitoo/claude-jarvis/releases/latest) and upload it in Claude's skill settings (where your plan allows custom skills).

Every option, Codex/Cursor paths, updating and uninstalling: [docs/INSTALL.md](docs/INSTALL.md). Then just work - the skill triggers on product and software work ("build", "ship", "plan", "launch", or a role name), or say *"Using superskill, ..."*.

### Scripts

Zero-dependency Node (18+). Paths assume the personal install; use `.claude/skills/superskill` for a project install.

```bash
S=~/.claude/skills/superskill/scripts

node $S/init.mjs                                  # create docs/superskill + .superskill/ (idempotent; --dir to relocate)
node $S/new.mjs prd "Waitlist MVP"                # new doc from a template with the next ID
node $S/new.mjs wo "Signup API" --role backend    # -> docs/superskill/work-orders/WO-0001-signup-api.md
node $S/board.mjs                                 # kanban + dependency check + cycle detection + "ready to start"
node $S/board.mjs --json                          # same, machine-readable
node $S/detect-stack.mjs                          # frontend + backend stack report (languages, DB/ORM, Docker, CI)
```

### Standards it follows

The skills cite current, verified versions (checked December 2026):

| Area | Standard |
|---|---|
| Security | [OWASP Top 10:2025](https://owasp.org/Top10/2025/), [OWASP ASVS 5.0](https://owasp.org/www-project-application-security-verification-standard/) |
| APIs | [OpenAPI 3.1 / 3.2](https://spec.openapis.org/oas/latest.html), errors as [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) |
| Accessibility | [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA |
| Performance | [Core Web Vitals](https://web.dev/articles/vitals) (LCP, INP, CLS) |
| Delivery | [DORA](https://dora.dev/) metrics, [Conventional Commits 1.0](https://www.conventionalcommits.org/en/v1.0.0/), [SemVer 2.0](https://semver.org/), [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) |
| Operations | OpenTelemetry, SLOs and error budgets, 12-factor |
| Product | JTBD, RICE / MoSCoW / Kano, North Star + HEART + AARRR, ADRs, C4 |

---

## Jarvis quick start

The daemon runs on the computer that has your code and your coding agent; the app runs on your phone (and desktop). Details, requirements and troubleshooting: [apps/jarvis-daemon/README.md](apps/jarvis-daemon/README.md) and [apps/jarvis-app/README.md](apps/jarvis-app/README.md).

```bash
# macOS / Linux (and Windows via WSL 2)
curl -fsSL https://jarvis.yigito.com/install.sh | sh
```

```powershell
# Windows, experimental
irm https://jarvis.yigito.com/install.ps1 | iex
```

The installer checks Node.js 20+, git and npm, clones this repo into `~/.jarvis/app`, builds it, puts a `jarvis` launcher in `~/.local/bin`, then runs `jarvis setup`. That wizard asks your name, picks the default coding agent, allow-lists project folders, offers the skill pack and local speech-to-text, runs `tailscale serve --bg 7777` (never Funnel), installs a login service and shows the pairing QR. No sudo, never as root; re-run to upgrade, `--uninstall` to remove. Read [the script](site/install.sh) first if you like. Options: `--yes`, `--no-onboard`, `--ref <tag>`, `--dir <path>`; `jarvis setup --step <name>` re-runs one step and `jarvis setup --dry-run` shows what it would do.

<details>
<summary>Install manually from a clone</summary>

```bash
git clone https://github.com/yigitoo/claude-jarvis.git && cd claude-jarvis
npm install && npm run build
npm link -w @superskill/jarvis-daemon  # puts `jarvis` on your PATH
jarvis workspace add ~/code/lineup     # allow-list a project folder (only from the computer)
jarvis doctor                          # check agents, Tailscale, permissions
jarvis start                           # daemon on 127.0.0.1:7777
tailscale serve --bg 7777              # HTTPS on your tailnet - no public ports
jarvis pair                            # shows a QR code with a one-time pairing code
```

</details>

Scan the QR code with your phone, open the app, and install it to your home screen. Then talk to it. To give other assistants the same memory, register `jarvis mcp` as an MCP server in Claude Code, Codex or Cursor.

## Security model

Jarvis runs agents that can change your code, so security is the design, not a feature. Summary (full threat model in [docs/PLAN.md](docs/PLAN.md)):

| Threat | Mitigation |
|---|---|
| Someone else reaches the daemon | Loopback bind only; remote access only over your tailnet; bearer token on every route |
| Pairing code brute force | One-time short-lived code, single use, rate limited |
| Stolen or lost phone | Device tokens stored hashed and revocable per device |
| Prompt injection makes the agent do something harmful | Mode-scoped tools; risk classifier; high-risk steps always need phone approval; destructive-command guard; workspace path confinement |
| Secret leakage | Redaction in events, approvals and audit log; writing `.env`-like files is high risk |
| Hostile web content in the phone browser | Same-origin app, strict CSP, token never in URLs |
| Runaway cost or loops | Turn limits, one task per workspace, cancel from the phone |
| The agent acting in your signed-in browser (Claude in Chrome, `agents.claude.chrome`, on by default; set it to `false` in `~/.jarvis/config.json` to turn it off) | Reading a page is low risk; opening pages is asked once per task; clicks and typing are asked; running script in a page or uploading a file is high risk. Never on server projects or in Ask mode |

## Roadmap

M0 foundation (superskill, protocol v1, daemon + PWA first cut) -> M1 Jarvis core hardening -> M2 voice replies and push notifications -> M3 more agent adapters and the brain over MCP -> M4 native app and a studio board -> v1.0 launch. Details and exit criteria: [docs/PLAN.md](docs/PLAN.md).

## Docs

- [Plan](docs/PLAN.md) - vision, architecture, security model, roadmap
- [Installation](docs/INSTALL.md) - the skill on every agent, every method, updating, uninstalling
- [Philosophy](docs/PHILOSOPHY.md) - why a studio, why files, why gates
- [Workflow](docs/WORKFLOW.md) - the pipeline end to end, the work-order lifecycle, the orchestration loop
- [FAQ](docs/FAQ.md)
- [Example: SaaS waitlist](examples/README.md) - every artifact the studio produces, filled in
- [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Notice](NOTICE.md)

## Credits

Jarvis and superskill stand on the shoulders of excellent open-source work:

- **[obra/superpowers](https://github.com/obra/superpowers)** by Jesse Vincent (MIT) - the process backbone: brainstorming-style intake, writing plans, subagent-driven development, test-driven development, systematic debugging, verification before completion, code review, and the "red flags" rationalization tables.
- **[garrytan/gstack](https://github.com/garrytan/gstack)** by Garry Tan (MIT) - office-hours premise challenges, multi-lens plan review (CEO / design / eng / devex), the review panel, real-browser QA, ship receipts, careful/guard destructive-command hooks, and the ethos of keeping passive context small.
- **[emilkowalski/skills](https://github.com/emilkowalski/skills)** by Emil Kowalski (MIT) - the motion and interaction-polish skills (animate, choreograph, gestures, animation reviews and audits, layout shift, worst-case data, prototypes, taste capture), adapted into generic skills routed from `ui-taste`.
- **[garrytan/gbrain](https://github.com/garrytan/gbrain)** (MIT) - the idea of a Markdown "brain" shared across assistants. Idea only; no code is reused.
- **[hsynozdamar-byte/open-playgrounds](https://github.com/hsynozdamar-byte/open-playgrounds)** and **[anomalyco/hex](https://github.com/anomalyco/hex)** - inspiration for driving agents remotely and for local voice input.
- **[yigitoo/ui-taste](https://github.com/yigitoo/ui-taste)** (same author) - embedded as the frontend design module. It owes everything to the libraries it teaches: [Radix](https://github.com/radix-ui/primitives) / Base UI / React Aria, [shadcn/ui](https://github.com/shadcn-ui/ui), [coss ui / Origin UI](https://github.com/origin-space/originui), [Sonner](https://github.com/emilkowalski/sonner), [Vaul](https://github.com/emilkowalski/vaul), [cmdk](https://github.com/dip/cmdk), [AutoAnimate](https://github.com/formkit/auto-animate), [Motion](https://github.com/motiondivision/motion), [GSAP](https://github.com/greensock/GSAP), [Animate UI](https://github.com/animate-ui/animate-ui), [Motion Primitives](https://github.com/ibelick/motion-primitives), [Magic UI](https://github.com/magicuidesign/magicui) and [React Bits](https://github.com/DavidHDev/react-bits).

What was adapted, and the upstream license texts: [NOTICE.md](NOTICE.md).

## Türkçe özet

**Jarvis**, geliştiriciler için gerçek hayatta bir JARVIS. Telefonundan sesle ya da yazıyla bilgisayarına iş veriyorsun; bilgisayardaki Jarvis, kodlama ajanını (Claude Code, Codex, Gemini CLI veya OpenCode) bir **ürün stüdyosu** gibi çalıştırıyor. Stüdyonun yöntemi **superskill**: bir ürün yöneticisi (PM) fikrini sorgular, ölçülebilir hedefleri olan bir PRD yazar ve onayını alır (Kapı A); backend bir OpenAPI sözleşmesi ve mimari kararlar (ADR) hazırlar, plan dört açıdan gözden geçirilir ve sözleşme dondurulur (Kapı B); iş emirleri frontend (ui-taste kontrol listesiyle), backend (OWASP/ASVS kontrol listesiyle) ve pazarlamaya paralel dağıtılır, önce test yazılır, her iş bağımsız olarak gözden geçirilir ve kanıt olmadan "bitti" denmez; yayın kapısından (Kapı C) sonra sürüm notları ve lansman planı hazırdır. Riskli her adımda telefonuna bir onay kartı düşer. Öğrenilen her şey Markdown "beyin"de tutulur ve tüm asistanlar aynı hafızayı paylaşır. Bağlantı yalnızca Tailscale üzerinden (açık port yok).

superskill tek başına da kurulabilir: `npx skills add yigitoo/claude-jarvis` ya da Claude Code içinde `/plugin marketplace add yigitoo/claude-jarvis` ve `/plugin install superskill@superskill`.

## License

[MIT](LICENSE) © 2026 Yiğit Gümüş. Adapted material from obra/superpowers and garrytan/gstack is MIT-licensed by their authors - see [NOTICE.md](NOTICE.md).

---

<div align="center">

**If Jarvis shipped something for you that you would otherwise only have started, consider giving it a star.**

</div>
