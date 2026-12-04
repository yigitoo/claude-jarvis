---
name: plan-review
description: Use when a plan, work orders and contract exist but nothing has been built yet and they need a hard look before Gate B - "review the plan", "is this plan good", "sanity check the architecture", "ready to build?", after writing-plans on M/L work, or when a plan changes materially mid-build. Gives up to four sequential review lenses (CEO/scope, design, developer experience, engineering last), a mechanical/taste/user-challenge classification for every finding, a decision log, and a single Gate B approval brief.
---

# Plan Review

## Overview

Before any implementer starts, the PRD, contract and plan are reviewed through up to four lenses - scope (CEO), design, developer experience, engineering - and every finding gets a decision. The PM settles mechanical calls itself; only taste and scope calls reach the user, together, in **one** approval.

**Core principle:** a bug found in the plan costs a sentence; the same bug found in review costs a fix loop; found in production it costs an incident. Review the plan as hard as the code.

This is the last step of **Gate B** in the superskill pipeline.

## When to use

- M and L work, after `writing-plans` produced the plan and work orders, with the contract ready to freeze.
- Re-run one lens when a plan changes materially mid-build (new endpoint -> eng + devex; new screen -> design + eng).
- Reviewing someone else's plan or RFC on request.

**Fast path:** the plan touches 3 files or fewer and nothing risky (auth, money, migrations, data deletion, multi-service boundaries, public API) -> run a focused eng lens only, and say so in one line.

**Do not use** on code (that is `code-review`) or on a PRD before Gate A (`writing-prds` self-review).

## The Iron Law

```
NO IMPLEMENTER STARTS UNTIL EVERY APPLICABLE LENS HAS RUN, EVERY FINDING HAS A
DECISION, AND THE USER HAS APPROVED THE GATE B BRIEF ONCE.
Mechanical: PM decides silently and logs. Taste: PM decides and surfaces.
Scope or premise changes: never auto-decided - the user approves each.
```

## Order and applicability

Run strictly in this order. Eng is always last because it must review the plan as the other lenses changed it.

| # | Lens | Runs when | Reference |
|---|---|---|---|
| 1 | CEO / scope | Always | `references/ceo-lens.md` |
| 2 | Design | The plan has UI | `references/design-lens.md` |
| 3 | DevEx | The plan exposes an API, SDK, CLI, webhook, config format, or agent tool others consume | `references/devex-lens.md` |
| 4 | Engineering | Always, last | `references/eng-lens.md` |

**With subagents:** dispatch one fresh reviewer per lens, **sequentially**, each with `../superskill/prompts/plan-reviewer.md` and `{{LENSES}}` set to that one lens, passing the PRD, contract, plan, work-order paths, Global Constraints, the lens reference file path, and the decision log so far. Model: most capable for CEO and eng on L work; standard for design and devex and for M work. Always set the model explicitly.

**Without subagents:** wear each hat in turn. Read the lens reference fresh, write that lens's findings and decisions into the plan's decision log, then start the next lens.

## The process

Create a todo per step.

1. **Pre-review audit** - read the brief, PRD, contract, plan header and every work order. Run `git log --oneline -30`, grep `TODO|FIXME` in files the plan touches, run `node ../superskill/scripts/board.mjs`. Note in-flight work that overlaps.
2. **Decide applicability** - which lenses run, and the fast path if it applies. Write it down.
3. **Lens 1: CEO / scope** (`references/ceo-lens.md`) - premise check, existing leverage, 12-month ideal, posture (expansion / selective expansion / hold / reduction), not-in-scope list.
4. **Lens 2: Design** if UI (`references/design-lens.md`) - rate 7 dimensions 0-10; for each below 8, write what a 10 looks like and fix the plan toward it.
5. **Lens 3: DevEx** if a developer-facing surface (`references/devex-lens.md`) - walk the developer journey, time to first success, errors as next steps, agents as users.
6. **Lens 4: Engineering** (`references/eng-lens.md`) - scope challenge, architecture, data flow, error and rescue map, edge cases, test plan, performance, operability, parallel lanes.
7. **Classify and decide every finding** (table below). Apply mechanical fixes to the plan and work orders now.
8. **Re-run plan self-review** from `writing-plans` step 7 on what changed (spec coverage, placeholders, type consistency, board).
9. **Gate B brief** - one message, one approval.
10. **On approval** - freeze the contract, set work orders ready, ledger line, hand off to `orchestrating-agents`.

## Classifying and deciding findings

| Class | Definition | Who decides | Where it shows |
|---|---|---|---|
| Mechanical | One clearly right answer: missing test, missing error state, contract typo, wrong dependency edge | PM, silently | Applied to plan; logged |
| Taste | Reasonable options are close: naming, component choice, borderline scope of a few files | PM decides, explains | Gate B brief, "Calls I made" |
| User challenge | Changes the user's stated direction, a premise, or scope (add or cut) | User only | Gate B brief, "Needs your decision" |

Decision principles, in order:
1. **Completeness** - prefer the option that covers the whole requirement (tests, edges, error paths) over a 90% shortcut.
2. **Pragmatic** - at equal coverage, the smaller, cleaner diff wins.
3. **Reuse** - existing code with proven callers beats new code.
4. **Explicit over clever.**
5. **Bias to action** - a decision now beats a question later.

Never invent a restriction (a rate limiter, an approval step, a size cap) without a concrete, named harm: data loss, security exposure, spend, public exposure, user-visible failure.

Log every decision in the plan file:

```markdown
## Decision log (plan review, 2026-12-04)
| # | Lens | Finding | Class | Decision | Why | Rejected option |
|---|------|---------|-------|----------|-----|-----------------|
| 1 | eng | Job not idempotent if run twice (deploy overlap) | mechanical | Unique (invoice_id, reminder_no) + insert-before-send | Anti-goal: duplicates | Advisory lock only |
| 2 | design | No empty state for reminder history | mechanical | Added "No reminders yet" state to WO-0004 | States are designed, not defaulted | - |
| 3 | ceo | SMS reminders would double reach | user challenge | Surface; recommend defer | PRD non-goal; deliverability unknown | Add now |
| 4 | eng | Job file name `job.ts` vs `runner.ts` | taste | `job.ts` | Matches src/jobs/* convention | runner.ts |
```

## Gate B - one approval

After eng closes:

```
Gate B - ready to build: invoice reminders
Contract: docs/superskill/contracts/invoice-reminders.openapi.yaml (frozen on approval)
Plan: docs/superskill/prd/invoice-reminders.plan.md - 5 work orders, 2 parallel lanes
Lenses: CEO (hold), Design (avg 8.6/10 after fixes), DevEx (skipped - no external API), Eng
Needs your decision:
  uc1. SMS reminders - recommend NOT now (PRD non-goal, deliverability untested); cost if wrong: one extra release later
Calls I made (check while reading):
  d1. Job lives in src/jobs/reminders.ts - matches existing jobs
  d2. Reminder history shows the last 3 only - keeps the invoice page short
Critical gaps fixed: 2 (job idempotency, paid-mid-run race)   Deferred: custom schedules, tone presets
Reply: approve | approve with changes (uc1=yes) | revise <what>
```

On approval: mark the contract frozen (front matter and ledger), set work orders to `todo`/ready, ledger line `Gate B: approved 2026-12-04 - plan docs/superskill/prd/invoice-reminders.plan.md`, then `orchestrating-agents`. Contract changes after Gate B are change requests: a PM ruling if additive and backward compatible, user approval if breaking.

## Worked example - good vs bad finding handling

Eng lens finds: the daily reminder job and the Stripe webhook can both touch an invoice at the same moment; if the webhook marks it paid after the job loaded it but before the send, the client gets a reminder for a paid invoice (a PRD anti-goal).

<Bad>
"Eng review: looks solid overall. A few small concerns about concurrency, but it's probably unlikely in practice. Approve?"
The finding is unlocated, dismissed as "unlikely" with no mechanism, has no decision-log row, and is folded into a vague approval request.
</Bad>

<Good>
Decision log row: `5 | eng | Paid-mid-run race: job loads invoice, webhook marks paid, job sends | mechanical | WO-0002: re-check status inside the send transaction (SELECT ... FOR UPDATE) and skip if paid; test "paid mid-run is skipped" pauses the job after load, runs the webhook, resumes | Anti-goal: reminder after payment | Accept as rare`.
WO-0002 gets the new acceptance criterion and test step. Gate B brief: "Critical gaps fixed: 1 (paid-mid-run race)". No question to the user - it is mechanical.
</Good>

## Common rationalizations

| Excuse | Reality |
|---|---|
| "The plan is obviously fine, skip the review" | The fast path exists for tiny plans. Everything else gets the lenses. |
| "I'll ask the user about each finding as I go" | One brief, one approval. Decide mechanical calls yourself. |
| "This scope cut is clearly right, I'll just apply it" | Scope changes are user challenges. Surface them. |
| "Design review means make it pretty" | It is states, flows, accessibility and copy. Visual taste is one line. |
| "No UI, so no developer experience either" | APIs, CLIs and agent tools have users. Run devex. |
| "Run eng first, it's the important one" | Eng runs last, on the plan the other lenses changed. |
| "Add a rate limiter just in case" | No restriction without a named harm. |
| "Parallel lens reviewers are faster" | Later lenses must see earlier decisions. Sequential. |

## Red flags - STOP

- An implementer was dispatched before the Gate B brief was approved.
- A finding has no row in the decision log (a silent discard).
- A scope change was applied without appearing under "Needs your decision".
- A failure path with no test, no handling, and silent to the user was left unfixed - that is a critical gap.
- The Gate B brief asks more than one round of questions.

## Quick reference

| Lens | Core question | Must produce |
|---|---|---|
| CEO | Right problem, right scope, right posture? | Posture, premise check, not-in-scope list |
| Design | Is every state, flow and string designed? | 7 scores, fixes toward 10 |
| DevEx | Can a developer or agent succeed in minutes unattended? | Journey walk, time-to-first-success count |
| Eng | Will it work, fail safely, and be testable and operable? | Error/rescue map, edge-case table, test plan |

## Integration

- **Before:** `writing-plans` (plan + work orders), design skills (`api-design`, `backend-architecture`, `data-modeling`, `frontend-architecture`, `threat-modeling`).
- **After:** `orchestrating-agents`.
- **Lens sources:** `ui-taste` (design lens), `api-design` (devex), `security-hardening`, `scalability`, `operations-sre` (eng).
- **Assets:** `../superskill/prompts/plan-reviewer.md`, `../superskill/templates/test-plan.md`, `../superskill/scripts/board.mjs`.
- **References:** `references/ceo-lens.md`, `references/design-lens.md`, `references/devex-lens.md`, `references/eng-lens.md`.

---
Adapted from garrytan/gstack `autoplan`, `plan-ceo-review`, `plan-design-review`, `plan-devex-review`, `plan-eng-review` (MIT).
