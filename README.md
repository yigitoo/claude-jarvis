<div align="center">

<img src="assets/logo.png" width="96" alt="superskill logo: a lead node connected to four discipline nodes">

# superskill

### One agent skill that runs a whole product team.

A **PM lead** turns your idea into a PRD, an API contract and work orders,
then directs **frontend** (with [ui-taste](https://github.com/yigitoo/ui-taste)), **backend** and **marketing** to industry standards -
with tests first, independent review and evidence before every "done".

[![License: MIT](https://img.shields.io/badge/license-MIT-black.svg?style=flat-square)](LICENSE)
[![Agent Skill](https://img.shields.io/badge/agent%20skill-SKILL.md-black?style=flat-square)](skills/superskill/SKILL.md)
[![Claude Code plugin](https://img.shields.io/badge/claude%20code-plugin-black?style=flat-square)](.claude-plugin/plugin.json)
[![check](https://img.shields.io/github/actions/workflow/status/yigitoo/superskill/check.yml?branch=main&label=check&style=flat-square&color=black)](.github/workflows/check.yml)
[![Works with](https://img.shields.io/badge/works%20with-Claude%20Code%20%7C%20Cursor%20%7C%20Codex%20%7C%20any%20SKILL.md%20agent-black?style=flat-square)](#-install)

[Install](#-install) · [How it works](#-how-it-works) · [The team](#-the-team) · [What's inside](#-whats-inside) · [Example](examples/README.md) · [Docs](docs/) · [Türkçe](#-türkçe)

</div>

---

```text
You:    "Build me an app so my cafe staff can swap shifts without texting me at 6 am."

Agent without superskill:  scaffolds a Next.js app · invents an API while building the UI
                           · purple gradient landing page · "Done! All tests pass." (no tests ran)

Agent with superskill:     Using superskill: full pipeline - intake first.
  PM         asks 3 questions, one at a time · finds the better product inside the request
             · sizes it L · writes the brief and a PRD  ─────────────── Gate A: you approve
  Backend    ADR + OpenAPI contract (RFC 9457 errors, cursor pagination, idempotency keys)
  PM         4-lens plan review, one batched question for you ──────── Gate B: contract frozen
  PM         6 work orders on a dependency board  →  FE ∥ BE ∥ Marketing in parallel
  Reviewer   re-runs the checks, doesn't trust the reports · QA in a real browser
  PM         release readiness with evidence ───────────────────────── Gate C: you ship
  Marketing  positioning · copy deck with real proof slots · launch plan
```

See the full run, file by file: **[examples/README.md](examples/README.md)**.

## ✨ Why

AI coding agents are fast individual contributors with no team around them. They start coding before anyone asked *why*, invent the API while building the UI, call things done without running anything, and treat marketing as an afterthought. **superskill gives the agent the team**: roles, documents that survive context loss, contracts between disciplines, gates where *you* decide, and a lead who makes logged calls in between instead of pinging you every five minutes.

- 🧭 **One entry point.** A lean `SKILL.md` (~150 lines) routes every request - idea, feature, bug, API, UI, launch, review - to the right playbook and sizes the ceremony to the work: a typo gets no PRD; an MVP gets the full pipeline.
- 📝 **Orders are files, not chat.** Work orders carry goal, why, contract, Given/When/Then acceptance criteria, out-of-scope and test plan, so any agent (or human) can pick one up cold.
- 🤝 **Contracts before code.** Frontend and backend build in parallel against a frozen OpenAPI contract; frontend mocks from it until the API lands.
- 🧪 **Evidence before claims.** TDD, systematic debugging and verification Iron Laws from [superpowers](https://github.com/obra/superpowers); a review panel and real-browser QA inspired by [gstack](https://github.com/garrytan/gstack).
- 🎨 **Taste included.** The frontend role embeds [ui-taste](https://github.com/yigitoo/ui-taste): 13 React UI and motion libraries, a motion budget and an anti-slop checklist.
- 📣 **Marketing from day one.** Positioning starts at discovery and shapes the product; copy decks feed the landing page; launch plans verify channel rules instead of guessing.
- 📚 **Current standards, cited.** OWASP Top 10:2025, ASVS 5.0, OpenAPI 3.1/3.2, RFC 9457, WCAG 2.2 AA, Core Web Vitals, DORA's five metrics, OpenTelemetry, Conventional Commits, SemVer.
- 🧰 **Stack-agnostic.** TypeScript, Go, Python, Rust, JVM, Elixir, Ruby, PHP, .NET - a zero-dependency detector reads your project first; your conventions beat the playbooks.

## 🚀 Install

**Claude Code plugin** (skill + 4 role agents + hooks) - recommended
```text
/plugin marketplace add yigitoo/superskill
/plugin install superskill@superskill
```

**Any agent that supports skills** (skills.sh CLI: Claude Code, Cursor, Codex, ...)
```bash
npx skills add yigitoo/superskill
```

**Claude Code - one-liner** (personal; add `--agents` for the role subagents)
```bash
curl -fsSL https://raw.githubusercontent.com/yigitoo/superskill/main/install.sh | bash -s -- --agents
```

**Claude Code - per project** (commit `.claude/` so your team gets it)
```bash
curl -fsSL https://raw.githubusercontent.com/yigitoo/superskill/main/install.sh | bash -s -- --project --agents
```

**Claude.ai / Claude Desktop** - upload `superskill.skill` from the [latest release](https://github.com/yigitoo/superskill/releases/latest) in your skill settings (where your plan allows custom skills).

More options (manual, custom dirs, updating, uninstalling, the guard hook): [docs/INSTALL.md](docs/INSTALL.md).

Then just work. Say what you want to build, fix, launch or review - or call it by name: *"use superskill to plan this feature"*.

## 🧠 How it works

```mermaid
flowchart LR
    I[0 Intake] --> D[1 Discover] --> P[2 Define<br/>PRD]
    P -->|Gate A<br/>you approve the PRD| X[3 Design<br/>ADR + contract<br/>+ plan review]
    X -->|Gate B<br/>contract frozen| W[4 Plan<br/>work orders]
    W --> FE[5 Build<br/>Frontend]
    W --> BE[5 Build<br/>Backend]
    W --> MK[5 Build<br/>Marketing]
    FE & BE & MK --> V[6 Verify<br/>review panel + QA]
    V -->|Gate C<br/>release readiness| L[7 Launch] --> LN[8 Learn<br/>metrics + retro]
```

**Size the work first** - ceremony has to earn its place:

| Size | Looks like | You get | Gates |
|---|---|---|---|
| **XS** | one file, obvious change | just the change + proof it works | verification |
| **S** | a few files, one discipline | a 5-10 line brief in chat | verification + self-review |
| **M** | feature across FE + BE | PRD-lite, contract, 2-8 work orders | A, B, C |
| **L** | new product / MVP / launch | full PRD, RFC/ADRs, contract, work orders, launch plan | A, B, C + marketing review |

**Gates are where you decide. Between gates, the PM decides** - every ambiguity becomes a logged ruling (`Ruling: what - why - cost if wrong`), so long runs don't stall. The PM stops only for irreversible or security-sensitive actions, publishing/pushing/spending, or a plan so broken every path is a guess.

## 👥 The team

| Role | Owns | Produces | Runs as |
|---|---|---|---|
| **PM (lead)** | problem, scope, priorities, sequencing, acceptance | brief, PRD, metrics plan, work orders, rulings, status, release notes | the main agent |
| **Frontend** | UX, UI, client state, a11y, performance | screens and components, client tests, visual checks | `superskill-frontend` |
| **Backend** | domain, data, APIs, auth, security, operations | OpenAPI/events contract, services, migrations, runbooks | `superskill-backend` |
| **Marketing** | positioning, messaging, launch, growth | positioning, copy deck, launch plan, SEO and analytics plans | `superskill-marketing` |
| **QA / Review** | independent verification | review verdicts, browser QA evidence, release readiness | `superskill-reviewer` |

No subagents in your tool? The agent wears each hat in turn - same documents, same gates.

Every implementer ends with one status: **DONE**, **DONE_WITH_CONCERNS**, **BLOCKED** or **NEEDS_CONTEXT**, plus files changed and the real command output. The reviewer's first rule: *do not trust the report.*

## 🗂️ What's inside

```text
skills/superskill/
├── SKILL.md                      # router, org chart, sizing, pipeline, orders, red flags (always loaded, lean)
├── playbooks/                    # loaded on demand
│   ├── pm/                       # intake, discovery, prd, prioritization, planning,
│   │                             # plan-review, orchestration, delivery, metrics
│   ├── engineering/              # tdd, debugging, verification, code-review, qa, git-workflow
│   ├── frontend/                 # frontend.md + ui-taste/ (GUIDE.md, 13 library refs, scripts)
│   ├── backend/                  # backend, stack-selection, architecture, api-design,
│   │                             # data, security, operations
│   └── marketing/                # positioning, copywriting, launch, seo, growth
├── templates/                    # 16: brief, PRD, RFC, ADR, work order, report, OpenAPI contract,
│                                 # test plan, release notes, PR body, launch plan, positioning,
│                                 # copy deck, status report, ledger, retro
├── prompts/                      # dispatch prompts: 3 implementers, reviewer, plan reviewer
└── scripts/                      # zero-dependency Node: init, new, board, detect-stack
agents/                           # plugin subagents: frontend, backend, marketing, reviewer
hooks/                            # SessionStart reminder + opt-in destructive-command guard
.claude-plugin/                   # plugin.json + marketplace.json
```

28 playbooks, ~3,300 lines of process - but the agent only pays for `SKILL.md` until a task needs more.

**In your project** superskill keeps a small, committed source of truth plus git-ignored scratch:

```text
docs/superskill/     brief.md  prd/  rfc/  adr/  contracts/  work-orders/  marketing/  releases/
.superskill/         ledger.md (recovers state after /clear)  reports/  reviews/
```

## 🛠️ Scripts

Node 18+, no dependencies. Paths below assume a personal install; with the plugin the agent knows where they are.

```bash
S=~/.claude/skills/superskill/scripts

node $S/detect-stack.mjs                 # languages, frameworks, DB/ORM, infra, CI, contracts - across monorepos
node $S/init.mjs                         # create the workspace (idempotent; --dir for your own docs layout)
node $S/new.mjs prd "Team invites"       # docs/superskill/prd/team-invites.md
node $S/new.mjs wo "Invite API" --role backend    # work-orders/WO-0001-invite-api.md (auto-numbered)
node $S/new.mjs adr "Use Postgres"       # adr/ADR-0001-use-postgres.md
node $S/board.mjs                        # kanban + "ready to start" + missing deps + cycles
node $S/board.mjs --json --check         # for agents and CI
```

```text
superskill board - docs/superskill/work-orders
6 work orders, 2 done (33%)

READY TO START (2)
  WO-0004  P1  S  frontend  Manager approval inbox  (after WO-0001)
  WO-0005  P2  S  marketing Landing page copy deck

WAITING ON DEPENDENCIES (1)
  WO-0006  waits on WO-0002, WO-0004
```

## 🛡️ Optional guard

Plugin users can turn on a PreToolUse guard that makes Claude Code **ask** before `rm -rf` outside scratch folders, force-pushes, `git reset --hard`, `DROP TABLE`, `terraform destroy`, `kubectl delete`, `npm publish` and similar. Off by default; enable it with the plugin option `destructive_guard`, `SUPERSKILL_GUARD=1`, or an empty `.superskill/guard` file. Details: [docs/INSTALL.md](docs/INSTALL.md#the-destructive-command-guard-opt-in).

## 📖 Docs

| | |
|---|---|
| [docs/INSTALL.md](docs/INSTALL.md) | every install path, updating, uninstalling, the guard |
| [docs/WORKFLOW.md](docs/WORKFLOW.md) | the pipeline phase by phase, work-order lifecycle, orchestration loop |
| [docs/PHILOSOPHY.md](docs/PHILOSOPHY.md) | why a PM-led studio, and what we borrowed and changed |
| [docs/FAQ.md](docs/FAQ.md) | stacks, token cost, other agents, existing projects, Turkish |
| [examples/README.md](examples/README.md) | Shiftly: one sentence to a private beta, every file included |
| [examples/prompts.md](examples/prompts.md) | copy-paste prompts for every mode |

## 🙏 Credits

superskill stands on the shoulders of two excellent MIT projects - read them, star them:

- **[obra/superpowers](https://github.com/obra/superpowers)** by Jesse Vincent - the process backbone: brainstorming, writing plans, subagent-driven development, TDD, systematic debugging, verification before completion.
- **[garrytan/gstack](https://github.com/garrytan/gstack)** by Garry Tan - office hours, multi-lens plan reviews, the review panel, real-browser QA, ship and retro, the careful guard, and the ethos of a small passive context.
- **[yigitoo/ui-taste](https://github.com/yigitoo/ui-taste)** - the embedded frontend taste module, which in turn teaches the agent [shadcn/ui](https://github.com/shadcn-ui/ui), [Radix](https://github.com/radix-ui/primitives), [coss / Origin UI](https://github.com/origin-space/originui), [Motion](https://github.com/motiondivision/motion), [GSAP](https://github.com/greensock/GSAP), [AutoAnimate](https://github.com/formkit/auto-animate), [Animate UI](https://github.com/animate-ui/animate-ui), [Motion Primitives](https://github.com/ibelick/motion-primitives), [Magic UI](https://github.com/magicuidesign/magicui), [React Bits](https://github.com/DavidHDev/react-bits), [Sonner](https://github.com/emilkowalski/sonner), [Vaul](https://github.com/emilkowalski/vaul) and [cmdk](https://github.com/dip/cmdk).

Exactly what was adapted from where: [NOTICE.md](NOTICE.md).

## 🤝 Contributing

Standards move; playbooks should too. Fact updates with an official link, sharper checklists, new stacks for the detector - see [CONTRIBUTING.md](CONTRIBUTING.md). Changes: [CHANGELOG.md](CHANGELOG.md).

## 🇹🇷 Türkçe

**superskill**, tek bir agent skill'i ile bütün bir ürün ekibini yönetir. Bir **PM** fikrinizi PRD'ye, API sözleşmesine ve iş emirlerine (work order) dönüştürür; **frontend** (ui-taste ile), **backend** ve **marketing** rollerini endüstri standartlarında yönlendirir. Önce test, bağımsız review ve kanıt olmadan "bitti" yok.

- Kurulum (Claude Code eklentisi): `/plugin marketplace add yigitoo/superskill` ardından `/plugin install superskill@superskill`
- Kurulum (her agent): `npx skills add yigitoo/superskill`
- Kullanım: Türkçe yazabilirsiniz - *"superskill ile şu fikri planla: ..."*. Dokümanlar İngilizce üretilir; isterseniz PRD'yi Türkçe yazmasını söyleyin.
- Kapılar (Gate A/B/C) sizin onay noktalarınızdır; aradaki kararları PM gerekçesiyle kayda geçirerek kendisi verir.

## License

[MIT](LICENSE) © 2026 Yiğit Gümüş
