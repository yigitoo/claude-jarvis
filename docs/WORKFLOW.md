# Workflow

How a request becomes shipped, verified product with superskill. The authoritative source is [SKILL.md](../skills/superskill/SKILL.md); this page walks through it with more context.

## 1. Route and size

Every request starts the same way: the agent announces `Using superskill: <mode> - <first step>`, routes the request to a playbook, and sizes the work.

| Size | Signals | Artifacts | Gates |
|---|---|---|---|
| **XS** | One file, obvious change, no behavior ambiguity | None. Do it, test it, say what you did | Verification |
| **S** | A few files, one discipline, clear behavior | 5-10 line brief in chat; work order optional | Verification + self-review |
| **M** | Feature across FE+BE, new endpoint or screen | PRD-lite, contract, 2-8 work orders | A, B, C |
| **L** | New product or MVP, several features, launch | Full PRD, RFC/ADRs, contract, work orders, launch plan | A, B, C + marketing review |

Bugs go straight to [debugging.md](../skills/superskill/playbooks/engineering/debugging.md) (root cause first), then [tdd.md](../skills/superskill/playbooks/engineering/tdd.md). UI-only, backend-only and marketing-only requests go to their discipline playbook. Everything M or L runs the pipeline below.

## 2. The pipeline (M and L)

```mermaid
flowchart LR
    I[0 Intake] --> D[1 Discover]
    D --> F[2 Define<br/>PRD]
    F --> GA{{Gate A<br/>user approves PRD}}
    GA --> DS[3 Design<br/>contract, RFC/ADR,<br/>plan review]
    DS --> GB{{Gate B<br/>contract freeze}}
    GB --> P[4 Plan<br/>work orders]
    P --> B1[5 Build: Frontend]
    P --> B2[5 Build: Backend]
    P --> B3[5 Build: Marketing]
    B1 & B2 & B3 --> V[6 Verify<br/>review, QA]
    V --> GC{{Gate C<br/>release readiness}}
    GC --> L[7 Launch]
    L --> LE[8 Learn]
```

| Phase | Owner | Produces (under `docs/superskill/`) | Playbooks |
|---|---|---|---|
| 0 Intake | PM | Understanding of *why*; 2-3 approaches, one chosen; `brief.md` | [pm/intake.md](../skills/superskill/playbooks/pm/intake.md) |
| 1 Discover | PM + Marketing | Problem, users/ICP, JTBD, assumptions, alternatives; positioning draft | [pm/discovery.md](../skills/superskill/playbooks/pm/discovery.md), [marketing/positioning.md](../skills/superskill/playbooks/marketing/positioning.md) |
| 2 Define | PM | `prd/<slug>.md`: goals, non-goals, stories, Given/When/Then criteria, metrics | [pm/prd.md](../skills/superskill/playbooks/pm/prd.md), [pm/prioritization.md](../skills/superskill/playbooks/pm/prioritization.md), [pm/metrics.md](../skills/superskill/playbooks/pm/metrics.md) |
| 3 Design | FE + BE, PM approves | `contracts/<slug>.openapi.yaml`, `rfc/`, `adr/`, UX flows; plan review | [backend/api-design.md](../skills/superskill/playbooks/backend/api-design.md), [backend/architecture.md](../skills/superskill/playbooks/backend/architecture.md), [frontend/frontend.md](../skills/superskill/playbooks/frontend/frontend.md), [pm/plan-review.md](../skills/superskill/playbooks/pm/plan-review.md) |
| 4 Plan | PM | `work-orders/WO-xxxx-*.md` with dependencies, interfaces, acceptance | [pm/planning.md](../skills/superskill/playbooks/pm/planning.md) |
| 5 Build | FE / BE / MKT agents | Code + tests, copy deck, assets; reports in `.superskill/reports/` | discipline playbooks + [engineering/tdd.md](../skills/superskill/playbooks/engineering/tdd.md) |
| 6 Verify | QA / Review | Review verdicts; test, a11y, security, performance evidence | [engineering/code-review.md](../skills/superskill/playbooks/engineering/code-review.md), [engineering/qa.md](../skills/superskill/playbooks/engineering/qa.md), [engineering/verification.md](../skills/superskill/playbooks/engineering/verification.md) |
| 7 Launch | PM + Marketing | PR with check record, release notes, launch plan executed | [pm/delivery.md](../skills/superskill/playbooks/pm/delivery.md), [marketing/launch.md](../skills/superskill/playbooks/marketing/launch.md) |
| 8 Learn | PM | Metrics review, retro, next bets | [pm/metrics.md](../skills/superskill/playbooks/pm/metrics.md), [pm/delivery.md](../skills/superskill/playbooks/pm/delivery.md) |

### The three gates

Gates are where **you** decide. Between gates, the PM decides and logs rulings.

- **Gate A - PRD approved.** You confirm the problem, scope, non-goals and success metrics. Nothing is designed before this.
- **Gate B - contract freeze.** A multi-lens plan review (CEO/scope, design via ui-taste, devex for APIs, engineering last) fixes mechanical issues silently and brings you only taste decisions (`d1`, `d2`, ...) and user challenges (`uc1`, ...) in **one message**, at most about seven items. You reply "approve" or list changes. The contract is then marked frozen and parallel build starts.
- **Gate C - release readiness.** A table of fresh evidence: acceptance criteria, tests, build, review, browser QA, contract conformance, security, accessibility, performance, migrations, observability, analytics, rollout/rollback, docs, launch assets. The PM recommends **ship**, **ship behind a flag** or **hold**; you decide.

## 3. Work orders

Work orders are how the PM gives orders. They are files, so they survive context loss and can be handed to any agent.

```yaml
---
id: WO-0002
title: Invite screen
role: frontend          # frontend | backend | marketing | qa
status: todo            # todo | in_progress | review | done | blocked
priority: P1            # P0-P3
size: S                 # XS | S | M | L
depends_on: [WO-0001]
prd: docs/superskill/prd/team-invites.md#invite-flow
contract: docs/superskill/contracts/team-invites.openapi.yaml
created: 2026-12-04
---
```

The body holds Goal, Why, Contract and interfaces (Consumes / Produces), Acceptance criteria in Given/When/Then, Out of scope, Definition of Done, Test plan and notes for the implementer ([template](../skills/superskill/templates/work-order.md)).

**Lifecycle:**

```
todo -> in_progress -> review -> done
            |            |
            +-> blocked <+      (needs a ruling, a dependency, or the user)
```

`board.mjs` reads the frontmatter of every work order and prints the kanban, the **ready to start** list (todo, all dependencies done, highest priority first), what is waiting on what, and problems: unknown dependencies, cycles, duplicate IDs, invalid status/role/priority.

## 4. The orchestration loop

After Gate B the PM runs [pm/orchestration.md](../skills/superskill/playbooks/pm/orchestration.md):

```
setup: feature branch or worktree, init.mjs, ledger, board.mjs clean, pre-flight conflict scan
loop:
  pick the next ready work order (board.mjs)
  -> set status: in_progress, record the base commit
  -> dispatch a fresh implementer (superskill-frontend / -backend / -marketing agent, or a role prompt)
  -> read the report: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
  -> dispatch a fresh reviewer (superskill-reviewer): spec compliance first, then quality
  -> fix loop if CHANGES_REQUIRED (max 3 rounds, then a ruling or re-scope)
  -> status: done, one line in the ledger
finally: whole-branch review panel -> Gate C
```

Two Iron Laws hold the loop together:

1. **Do not trust the report.** Every work order is reviewed by someone who did not write it, against its acceptance criteria and the frozen contract, by reading the diff and re-running checks.
2. **The ledger is the memory.** `.superskill/ledger.md` records the phase, the work-order table, rulings and open risks after every state change. After a `/clear` or compaction, the PM reads the ledger and `git log` and resumes at the first unfinished work order. It never re-dispatches finished work.

Independent work orders (typically FE vs BE vs MKT after the contract freeze) run in parallel. Two implementers never touch the same files at the same time.

## 5. A worked mini timeline

"Add team invites to my SaaS" - sized **M**.

| Step | What happens | Files |
|---|---|---|
| Intake | PM reads the repo (`detect-stack.mjs`), asks one question at a time: who invites whom, what happens to pending invites. Offers 3 approaches, recommends email links with expiry. | `brief.md` |
| Define | PRD-lite: 4 stories, 11 Given/When/Then criteria, North Star "teams with 2+ active members", guardrail "invite email bounce rate". **Gate A**: you approve. | `prd/team-invites.md` |
| Design | Backend drafts the contract: `POST /invites` with Idempotency-Key, `GET /invites` cursor-paginated, RFC 9457 errors. ADR: tokens hashed at rest. Plan review auto-fixes 6 items and asks you 2 (`d1` invite expiry 7 days, `d2` rate limit). **Gate B**: "approve, d2 50/hour". | `contracts/team-invites.openapi.yaml`, `adr/ADR-0001-*.md` |
| Plan | 5 work orders: WO-0001 invites API (backend), WO-0002 accept endpoint (backend), WO-0003 invite screen (frontend, mocks from the contract), WO-0004 invite email copy (marketing), WO-0005 e2e flow (qa, depends on all). | `work-orders/WO-000{1..5}-*.md` |
| Build | Backend and frontend run in parallel; the reviewer catches a missing object-level authorization check on WO-0002 (CRITICAL); fixed in round 2. | `.superskill/reports/`, ledger |
| Verify | Playwright run of the invite flow, keyboard pass on the dialog, contract tests green. **Gate C**: PM recommends "ship behind a flag". | `prd/team-invites.test-plan.md`, PR body with check record |
| Launch / Learn | Release notes, changelog entry; two weeks later, retro against the PRD metrics. | `releases/*.md` |

A complete end-to-end sample lives in [examples/](../examples/README.md).

## 6. Without subagents

Subagents are an accelerator, not a requirement. Without an `Agent` tool (or in other agents that do not support them), the same model wears each hat in turn: it writes the work order as the PM, implements it as the discipline following the role prompt in `prompts/`, then switches to the reviewer and reviews its own diff against the work order with fresh eyes - re-running every check. The documents, gates, statuses and ledger are identical. If a fresh session is available, use it for the final whole-branch review so the work is not only grading itself.

## 7. In an existing project

1. **Read before planning.** `node <skill-dir>/scripts/detect-stack.mjs` reports languages, frameworks, data layer, databases, infra, CI, contract files and any existing superskill workspace, across monorepo folders (`apps/*`, `packages/*`, `services/*`, `frontend`, `backend`, ...). Use `--json` to parse it.
2. **Respect what is there.** The project's CLAUDE.md / AGENTS.md, stack and conventions win. Existing API specs become the contract; existing ADRs stay where they are.
3. **Create the workspace once.** `node <skill-dir>/scripts/init.mjs` is idempotent: it creates `docs/superskill/` and the git-ignored `.superskill/`, and adds `.superskill/` to `.gitignore`. If you already keep product docs elsewhere, run `init.mjs --dir docs/product` once; the choice is recorded in `.superskill/config.json` and `new.mjs` and `board.mjs` follow it. Preview with `--dry-run`.
4. **Start small.** Your first request in an existing codebase is often S or M. Ceremony scales down; the evidence rules do not.

## Script reference

| Command | What it does |
|---|---|
| `init.mjs [projectDir] [--dir <path>] [--dry-run] [--json]` | Create the workspace (never overwrites) |
| `new.mjs <type> "<title>" [--role <r>] [--wo <id>] [--project <dir>] [--dir <path>] [--force] [--print]` | New document from a template; IDs (WO-0001, ADR-0001, RFC-0001) are numbered for you |
| `board.mjs [--project <dir>] [--dir <path>] [--role <r>] [--json] [--check]` | Kanban, ready list, dependency problems; `--check` exits 1 on problems (CI) |
| `detect-stack.mjs [dir] [--json]` | Read-only stack report with recommendations |

`new.mjs` types: `brief`, `prd`, `rfc`, `adr`, `wo`, `contract`, `test-plan`, `release`, `retro`, `launch`, `positioning`, `copy`, `report`, `pr`, `status`, `ledger`. Work orders require `--role`.
