# Workflow

This page walks through a superskill run end to end: the pipeline and its gates, the life of a single work order, and the orchestration loop the PM runs while the disciplines build. The worked example in [examples/saas-waitlist](../examples/saas-waitlist/) contains every artifact mentioned here, filled in.

Names in backticks like `writing-plans` are skills (`skills/<name>/SKILL.md`). Paths starting with `templates/`, `prompts/` or `scripts/` are inside the router skill folder (`skills/superskill/`). Paths starting with `docs/superskill/` or `.superskill/` are in **your** project.

## 1. Routing and sizing

Every request starts with the bootstrap in `skills/superskill/SKILL.md`, which the SessionStart hook injects in full:

1. **Route.** Skill descriptions pick the skill; `skills/superskill/references/routing.md` is the fallback table. Process skills (intake, debugging) come before discipline skills.
2. **Size.** XS / S / M / L decides which artifacts and gates apply (`skills/superskill/references/operating-model.md`).
3. **Announce.** `Using superskill: <mode> - <what I'll do first>.`

| Size | What happens |
|---|---|
| XS | Do it, test it, show the evidence. No documents. |
| S | A 5-10 line brief in chat, then build with TDD and verification. |
| M | PRD-lite, contract, 2-8 work orders. Gates A, B, C. |
| L | Full PRD, RFC/ADRs, contract, work orders, launch plan. Gates A, B, C + marketing review. |

The rest of this page describes M and L.

## 2. The pipeline

```mermaid
flowchart LR
    I[0 Intake] --> D[1 Discover] --> DF[2 Define]
    DF --> GA{{Gate A}} --> DS[3 Design] --> GB{{Gate B}} --> P[4 Plan]
    P --> B[5 Build<br/>FE ∥ BE ∥ MKT] --> V[6 Verify] --> GC{{Gate C}} --> L[7 Launch] --> LR[8 Learn]
```

### 0 Intake - PM - `product-intake`

- **Look before you ask.** Read the repo, README, existing docs, `detect-stack.mjs` output. Never ask what the files already answer.
- **One question at a time**, aimed at *why*: who it is for, what must be true soon, what is out.
- **Challenge the premise** (M/L): is there a sharper product inside the request?
- **2-3 approaches** with a recommendation. The user picks.
- Output: `docs/superskill/brief.md`.

### 1 Discover - PM + Marketing - `product-discovery`, `positioning`

Problem, ICP, jobs to be done, current alternatives, riskiest assumptions. Marketing drafts positioning now, because it sharpens the PRD. Output: discovery notes in the brief, `docs/superskill/marketing/positioning.md`.

### 2 Define - PM - `writing-prds`, `product-metrics`

`docs/superskill/prd/<slug>.md`: measurable goals, non-goals, user stories with Given/When/Then acceptance criteria, non-functional requirements (performance, security, accessibility), metrics, risks, open questions.

**Gate A - the user approves the PRD.** Scope is now fixed; changes after this point are explicit.

### 3 Design - Frontend + Backend, PM approves - `api-design`, `backend-architecture`, `frontend-architecture`

- Backend writes the **contract**: `docs/superskill/contracts/<slug>.openapi.yaml` (OpenAPI 3.1 or 3.2, RFC 9457 errors, pagination, idempotency, auth) plus event schemas if any.
- Architecture decisions become **ADRs** (`docs/superskill/adr/ADR-0001-*.md`); bigger designs get an **RFC**.
- Frontend sketches flows and states; visual and motion calls go through `../ui-taste/SKILL.md`.
- Marketing turns positioning into a **copy deck** with stable keys (`hero.title`, `faq.*`) the frontend will consume.

### Plan review - `plan-review`

Before anything is built, the plan and contract go through four lenses: **CEO/scope** (is this the right cut?), **Design** (UI only), **DevEx** (APIs, SDKs, CLIs), **Engineering** (architecture, data flow, edge cases, test plan - always last). Mechanical fixes are applied; only taste and scope calls go to the user.

**Gate B - one approval: plan + contract freeze.** From here the contract is the source of truth. Additive, backward-compatible changes are PM rulings; breaking changes go back to the user.

### 4 Plan - PM - `writing-plans`

The plan header (goal, architecture, stack, spec link, global constraints, review focus) plus **work orders** in `docs/superskill/work-orders/`, created with `scripts/new.mjs wo "<title>" --role <role>`. Each is right-sized (an L work order should be split), declares `depends_on`, and lists exactly what it consumes and produces. `scripts/board.mjs` checks for missing dependencies and cycles and shows what is ready.

### 5 Build - Frontend ∥ Backend ∥ Marketing

Work orders with no unfinished dependencies run **in parallel**. Frontend mocks from the frozen contract, so it does not wait for backend. Every discipline follows the discipline contract (`skills/superskill/references/operating-model.md`) and `test-driven-development`: failing test first, then code.

### 6 Verify - QA / Review - `code-review`, `browser-qa`, `verification-before-completion`

Per-order review (spec compliance, then quality), a final whole-branch review, real-browser QA, accessibility (WCAG 2.2 AA), security (OWASP Top 10:2025 / ASVS 5.0 checklist), performance (Core Web Vitals, API latency targets from the PRD).

**Gate C - release readiness.** A checklist of evidence: all orders done, reviews passed, tests and checks green with output attached, release notes drafted, rollback plan known. The user says ship.

### 7 Launch - PM + Marketing - `shipping-releases`, `launch-planning`

Release notes (`docs/superskill/releases/vX.Y.Z.md`), version per SemVer, PR body with its check record, analytics live, launch plan executed. Publishing, posting and spending are the user's actions; the PM prepares them.

### 8 Learn - PM - `product-metrics`

Compare metrics with the PRD's goals, run a retro, pick the next bet. That bet re-enters at Intake.

## 3. The work-order lifecycle

```mermaid
stateDiagram-v2
    [*] --> todo: PM writes WO (new.mjs wo)
    todo --> in_progress: dependencies done, PM dispatches
    in_progress --> in_review: implementer reports DONE / DONE_WITH_CONCERNS
    in_progress --> blocked: implementer reports BLOCKED / NEEDS_CONTEXT
    blocked --> in_progress: PM ruling or new context
    in_review --> in_progress: reviewer finds issues (fix loop)
    in_review --> done: review passes with evidence
    done --> [*]
```

Frontmatter (exact keys):

```yaml
---
id: WO-0002
title: Double opt-in and referral positions
role: backend            # frontend | backend | marketing | qa
status: todo             # todo | in_progress | in_review | done | blocked
priority: P0             # P0 - P3
size: M                  # XS | S | M | L
depends_on: [WO-0001]    # flow list of work-order ids
prd: docs/superskill/prd/waitlist-mvp.md
contract: docs/superskill/contracts/waitlist-mvp.openapi.yaml
owner: superskill-backend
---
```

Body sections (see `templates/work-order.md`): Goal, Why, Contract / Interfaces (Consumes, Produces), Files, Acceptance criteria (Given/When/Then), Out of scope, Definition of Done, Test plan, Notes.

### Report statuses

An implementer ends every work order with exactly one status (`templates/report.md`, saved under `.superskill/reports/`):

| Status | Meaning | PM response |
|---|---|---|
| **DONE** | All acceptance criteria met, evidence attached | Send to review |
| **DONE_WITH_CONCERNS** | Done, but something deserves a look (risk, smell, assumption) | Read the concern, then review; maybe a follow-up order |
| **BLOCKED** | Cannot proceed (missing dependency, broken environment, contract gap) | Unblock, re-plan, or escalate if it is a stop condition |
| **NEEDS_CONTEXT** | A question only the PM or user can answer | Answer with a ruling, or ask the user if it changes scope |

### Rulings

After Gate A/B approval, the PM resolves ambiguity itself and logs it in the ledger:

```text
Ruling: FE uses copy-deck keys, not placeholder strings - copy is final in WO-0004 - cost if wrong: one string PR.
```

It stops for the user only on: irreversible or destructive actions; security-sensitive actions; publishing, pushing or spending outside the workspace; or a plan so broken that every path is a guess.

## 4. The orchestration loop

`orchestrating-agents` (adapted from superpowers' subagent-driven development):

```mermaid
flowchart TD
    S[Read ledger + board.mjs] --> R{Ready orders?}
    R -->|yes| DP[Dispatch each ready order<br/>to a fresh subagent with its role prompt]
    DP --> RP[Collect reports]
    RP --> ST{Status}
    ST -->|BLOCKED / NEEDS_CONTEXT| RU[Ruling or escalate] --> S
    ST -->|DONE / DONE_WITH_CONCERNS| RV[Reviewer: spec compliance, then quality<br/>reads the diff, re-runs checks]
    RV -->|issues| FX[Fix loop - capped] --> RV
    RV -->|pass| DN[Mark done, update ledger] --> S
    R -->|no, all done| FR[Final whole-branch review + QA] --> GC{{Gate C}}
    R -->|no, waiting| S
```

Key rules:

1. **Fresh subagent per work order.** It gets the work order, the PRD section, the contract and its role prompt (`prompts/frontend-implementer.md`, `prompts/backend-implementer.md`, `prompts/marketing-implementer.md`) - not the whole conversation. Implementers do not spawn subagents of their own.
2. **Parallel where independent.** Orders with no unfinished `depends_on` and no overlapping files run at the same time.
3. **Do not trust the report.** The reviewer (`prompts/reviewer.md`) checks spec compliance first, then code quality, against the diff and fresh command output.
4. **Capped fix loop.** If review keeps failing, the PM stops the loop and re-plans or escalates instead of grinding.
5. **Ledger for recovery.** `.superskill/ledger.md` records dispatches, statuses, rulings and gate approvals, so the run survives context compaction or a new session.
6. **Continuous execution.** Between gates the PM keeps going; it reports progress without asking permission for each step.
7. **Final review.** After the last order, a whole-branch review and QA pass look for problems no single order could see (integration, consistency, security across the surface).

Without subagents, the same loop runs sequentially in one agent: it takes the implementer role for one order, then the reviewer role for that order, then the next.

## 5. Where everything lives

```text
your-project/
├── docs/superskill/                 # committed
│   ├── brief.md                     # 0 Intake / 1 Discover
│   ├── prd/<slug>.md                # 2 Define (Gate A)
│   ├── rfc/ adr/                    # 3 Design
│   ├── contracts/<slug>.openapi.yaml  # 3 Design (frozen at Gate B)
│   ├── work-orders/WO-0001-*.md     # 4 Plan
│   ├── marketing/                   # positioning, copy deck, launch plan
│   └── releases/vX.Y.Z.md           # 7 Launch
└── .superskill/                     # git-ignored
    ├── ledger.md                    # orchestration state, rulings, gate approvals
    ├── reports/                     # implementer reports, status reports
    └── reviews/                     # review packages and verdicts
```

## 6. Commands you will use

```bash
S=~/.claude/skills/superskill/scripts
node $S/init.mjs                                # workspace
node $S/new.mjs prd "Waitlist MVP"              # PRD from template
node $S/new.mjs adr "Modular monolith on Postgres"
node $S/new.mjs wo "Signup API" --role backend  # next WO-xxxx
node $S/board.mjs                               # board, ready list, dependency + cycle check
node $S/board.mjs --root examples/saas-waitlist # try it on the example
node $S/detect-stack.mjs                        # what the project already uses
```

## Related

- [PHILOSOPHY.md](PHILOSOPHY.md) - why the pipeline looks like this
- [FAQ.md](FAQ.md)
- [SKILL.md](../skills/superskill/SKILL.md) - the bootstrap router
- [operating-model.md](../skills/superskill/references/operating-model.md) - roles, sizing, pipeline, discipline contract, workspace, scripts
