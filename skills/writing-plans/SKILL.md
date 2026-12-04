---
name: writing-plans
description: Use when an approved PRD (Gate A) and a contract or design exist and the work must be broken into executable units before anyone codes - "plan the implementation", "break this into tasks", "create work orders", "what are the steps", M/L work before Gate B, or any multi-step change that more than one agent or session will execute. Gives the plan header with Global Constraints and Review Focus, file map, right-sized work orders with exact files, interfaces, Given/When/Then acceptance and bite-sized TDD steps with complete code and commands, dependency lanes checked with board.mjs, and the plan self-review.
---

# Writing Plans

## Overview

Write the plan for an implementer who has never seen this codebase or this conversation. Assume they write idiomatic code once they know the exact interface and the exact test. What they cannot know is what you decided: which files, which names and signatures, which values from the spec, which tests prove each unit. The plan records those decisions as **work orders** - files, not chat - so they survive context loss and can go to any agent.

**Core principle:** a plan is the set of decisions an implementer cannot make alone, broken into bite-sized steps that each produce one checkable result. DRY. YAGNI. TDD. Frequent commits.

**Announce at start:** "I'm using the writing-plans skill to create the implementation plan."

Phase 4 of the superskill pipeline. Output: `docs/superskill/prd/<slug>.plan.md` plus `docs/superskill/work-orders/WO-xxxx-*.md`.

## When to use

- After **Gate A** (PRD approved) and once the design phase produced a contract (`docs/superskill/contracts/`) and any RFC/ADRs.
- Before **Gate B** closes: the plan is reviewed with the contract by `plan-review`.
- **M:** 2-8 work orders. **L:** as many as needed, grouped by milestone. **S:** one optional work order, or the steps inline in chat.
- Any multi-step change that will be executed by subagents, a later session, or another assistant (Jarvis follow-ups, Codex, Gemini CLI).

**Do not use** before scope is approved (`writing-prds`), or to explore a design (`product-intake`, a spike).

## The Iron Law

```
NO WORK ORDER WITHOUT: EXACT FILES, INTERFACES IT CONSUMES AND PRODUCES,
GIVEN/WHEN/THEN ACCEPTANCE, AND A TEST THAT PROVES IT.
NO PLACEHOLDERS: a step that decides nothing ("handle edge cases", "add tests",
"TBD", "// ... rest of implementation") is a gap, not a step.
```

## The process

Create a todo per step.

### 1. Scope check

- If the PRD covers several independent subsystems, split into separate plans, each producing working, testable software on its own.
- Confirm the contract is frozen or about to be at Gate B. Frontend and backend never plan against a guessed API.
- Read `docs/superskill/adr/` and the existing code paths the PRD touches. Follow established patterns; note any you must break and why.

### 2. Map the files

Before writing tasks, list every file to create or modify and its single responsibility. This is where decomposition is locked in.

```
src/reminders/schedule.ts        pure: which reminder (if any) is due for an invoice on a date
src/reminders/job.ts             daily job: load overdue invoices, send due reminders, record them
src/reminders/job.test.ts        job behavior incl. idempotency
src/reminders/schedule.test.ts   schedule rules
src/invoices/routes.ts:88-120    MODIFY: add POST /invoices/{id}/mark-paid
web/src/invoices/ReminderStatus.tsx   reminder line on invoice page
```

- One clear responsibility per file; prefer small focused files - you and the implementer reason best about code that fits in context.
- Split by responsibility, not technical layer; files that change together live together.
- In existing codebases follow established patterns. Do not restructure unilaterally; splitting a file you must touch that has grown unwieldy is fine.

### 3. Write the plan header

`docs/superskill/prd/<slug>.plan.md`, next to its PRD:

```markdown
# Invoice reminders - Implementation Plan

> For agentic workers: execute with the `orchestrating-agents` skill (or inline per its
> "without subagents" section). Work orders use checkbox steps; never skip one.

**Goal:** Overdue invoices trigger client reminders that stop when the invoice is paid.
**Architecture:** A pure schedule function decides which reminder is due; a daily job applies
it and records sends idempotently; the Stripe webhook and a manual button mark invoices paid.
**Stack:** Node 22, TypeScript 5, Fastify, Postgres via Kysely, Vitest; React 19 web app (as detected).
**Spec:** docs/superskill/prd/invoice-reminders.md | **Contract:** docs/superskill/contracts/invoice-reminders.openapi.yaml

## Global Constraints
- Reminder offsets: +3, +7, +14 days after due date, in the freelancer's time zone (PRD FR-2).
- At most one reminder per invoice per day, ever (PRD anti-goal).
- Errors are RFC 9457 problem+json (contract).
- WCAG 2.2 AA on changed UI. No new runtime dependencies without a ruling.

## Review Focus
- Job runs twice on the same day (deploy overlap) -> WO-0002 test "second run sends nothing".
- Invoice paid between job load and send -> WO-0002 test "paid mid-run is skipped".
- DST change week -> WO-0001 test "offset counts calendar days across DST".
- Client email removed after first reminder -> WO-0002 test "missing email records skip".
- Webhook arrives before invoice exists locally -> WO-0003 test "unknown invoice returns 200, logs".

## Work orders
| ID | Role | Title | Size | Depends on | Lane |
|----|------|-------|------|------------|------|
| WO-0001 | backend | Reminder schedule rules | S | - | BE |
| WO-0002 | backend | Daily reminder job | M | WO-0001 | BE |
| WO-0003 | backend | Mark paid (webhook + button API) | S | - | BE |
| WO-0004 | frontend | Reminder status + mark-paid button | S | contract mock | FE |
| WO-0005 | qa | Integration + e2e | S | WO-0002..4 | - |

## Dependency graph
WO-0001 --> WO-0002 --+
WO-0003 --------------+--> WO-0005
WO-0004 (mock) -------+
```

**Global Constraints** bind every work order implicitly; reviewers get them verbatim. Copy exact values from the PRD and contract, one line each.

**Review Focus** lists the ~5 inputs or failure modes the spec implies but no acceptance criterion covers, most likely to bite a real user first. The spec's silence on an input is not permission for that input to break the program. Each line names the work order that gets a test for it - then add that test to the work order.

### 4. Right-size the work orders

A work order is the smallest unit that carries its own test cycle and is worth a fresh reviewer's gate.

- Fold setup, config, scaffolding and docs into the work order whose deliverable needs them.
- Split only where a reviewer could reject one piece while approving its neighbor.
- Each ends with an independently testable deliverable.
- One role per work order (frontend | backend | marketing | qa). Cross-role features become a pair linked by the contract.
- Size: S = under about 2 hours of agent work, M = about half a day. Bigger -> split.
- Several tiny same-shape edits (rename a constant in 6 files) -> one batched work order, not six.

### 5. Write each work order

Create: `node ../superskill/scripts/new.mjs wo "<title>" --role backend` (run from the project root; path relative to this skill's folder - resolve it to absolute) -> `docs/superskill/work-orders/WO-xxxx-<slug>.md` from `../superskill/templates/work-order.md`. Fill the front matter (`id`, `role`, `status: todo`, `priority`, `size`, `depends_on`, `prd`, `contract`) and the body: Goal, Why, Contract/Interfaces (Consumes / Produces with exact signatures), Files, Acceptance criteria, **Steps**, Out of scope, Definition of Done, Test plan.

**Steps are bite-sized** - one action, one checkable result, 2-5 minutes each:

```markdown
- [ ] **Step 1: Write the failing test** `src/reminders/schedule.test.ts`
      (complete test code in the step - see example)
- [ ] **Step 2: Run it and watch it fail**
      Run: `npx vitest run src/reminders/schedule.test.ts`
      Expected: FAIL - "Cannot find module './schedule'"
- [ ] **Step 3: Implement `dueReminder`** in `src/reminders/schedule.ts` (complete code)
- [ ] **Step 4: Run it and watch it pass**
      Run: `npx vitest run src/reminders/schedule.test.ts`   Expected: PASS (5 tests)
- [ ] **Step 5: Commit**
      `git add src/reminders/schedule.ts src/reminders/schedule.test.ts && git commit -m "feat(reminders): schedule rules"`
```

What each kind of step contains - enough to write exactly one reasonable thing:

| Step kind | Must contain |
|---|---|
| Test | Complete test code: name (= the PRD scenario title), setup, assertions with the spec's exact values |
| Code | File path, exact signature, and complete code - or, where signature plus test fully determine a trivial body, the signature and the one line of approach. Never a fragment with `...` |
| Verification | The exact command and the output that means it passed |
| Reference to another work order | Point at its Interfaces block; do not repeat its code |
| Commit | Exact `git add` paths and a Conventional Commits message |

Full worked work order with complete code: `references/work-order-example.md`.

Behavior uses TDD (`test-driven-development`): failing test -> watch it fail -> minimal code -> watch it pass -> commit. Marketing work orders replace code steps with deliverable steps (copy deck keys, assets) and a review checklist as the "test". Learning or research prototypes (`rapid-prototyping`, `ml-research`) use an experiment step instead: command, metric, expected range.

### 6. Dependencies and parallel lanes

- `depends_on` only for real producer -> consumer edges (an interface, a migration, a copy key). Never "feels earlier". False edges kill parallelism.
- Once the contract is frozen, FE and BE run in **parallel lanes**: FE builds against a mock generated from the contract; BE implements the contract; a final integration work order swaps mock for real and runs e2e.
- Marketing runs its own lane from positioning to launch assets.
- Work orders in different lanes must touch **disjoint files**. Two need the same file -> sequence them, or move the shared piece into its own earlier work order.

Check the board from the project root: `node ../superskill/scripts/board.mjs` (kanban view, dependency check, cycle detection, "Ready to start" list; `--json` for machines; exit code 1 on a missing dependency, cycle or duplicate id). Fix every error before Gate B. Example output:

```
TODO (2)
  WO-0001   P1  S   backend    Reminder schedule rules
  WO-0002   P1  M   backend    Daily reminder job  <- WO-0001(todo)
Ready to start (1)
  WO-0001   P1  S   backend    Reminder schedule rules
```

### 7. Self-review the plan

A checklist you run yourself, with the PRD open. Fix inline; no re-review needed.

1. **Spec coverage** - every PRD story and acceptance criterion maps to a work order. List gaps; add the work order.
2. **Placeholder scan** - search the plan for `TBD`, `TODO`, `...`, "appropriate", "handle", "as needed", "etc.", "similar to". Each hit is a gap.
3. **Type consistency** - names and signatures consumed later match what earlier work orders produce. `clearLayers()` in WO-0003 but `clearFullLayers()` in WO-0007 is a bug.
4. **Review Focus** - each line has an owning work order with a test for it. An empty section means you checked and found none, not that you skipped it.
5. **Proportion** - a plan several times longer than the code it describes has become a transcript. Keep complete code for tests, algorithms and exact copy; for bodies the signature and tests fully determine, signature plus one line of approach.
6. **Board** - `board.mjs` exits 0, no cycles, the first ready set is non-empty, parallel lanes have disjoint files.

### 8. Hand-off

The plan and contract go through `plan-review`, which closes **Gate B** with one user approval. Then execute with `orchestrating-agents`. Message:

```
Plan saved: docs/superskill/prd/invoice-reminders.plan.md - 5 work orders, 2 parallel lanes.
Next: plan review (CEO + eng lenses, design because there is UI), then one Gate B approval.
```

## Common rationalizations

| Excuse | Reality |
|---|---|
| "The implementer will figure out the file layout" | Then two implementers figure it out differently. Decide it here. |
| "Step: add appropriate validation" | Decides nothing. Name the rule, the error, the test. |
| "Tests are a separate work order at the end" | Tests ship with the behavior they prove. |
| "FE can start, the API is roughly known" | Roughly known APIs drift. Freeze the contract, generate the mock. |
| "These two can run in parallel" (same file) | They will conflict. Sequence or split the shared piece. |
| "WO-0007 depends on everything, to be safe" | False edges serialize the whole plan. Real edges only. |
| "I'll write `// ...` for the boring part" | The boring part is where the implementer guesses. Complete code or a determining signature + test. |
| "The plan is obvious, skip self-review" | Type mismatches between work orders are found here or in production. |

## Red flags - STOP

- A work order without a Files section or without a test.
- A step containing "TBD", "similar to WO-x", "handle errors", or `...` in code.
- Two lanes touching the same file.
- A Review Focus line with no owning test.
- `board.mjs` exits 1.
- You are planning against a contract that is not frozen.

## Quick reference

| Item | Where | Created by |
|---|---|---|
| Plan header | `docs/superskill/prd/<slug>.plan.md` | hand, from the header block above |
| Work order | `docs/superskill/work-orders/WO-xxxx-<slug>.md` | `node ../superskill/scripts/new.mjs wo "<title>" --role <role>` |
| Board | stdout | `node ../superskill/scripts/board.mjs [--json]` |
| Test plan (L) | `docs/superskill/releases/<slug>-test-plan.md` | `node ../superskill/scripts/new.mjs test-plan "<slug>"` |
| Statuses | front matter | todo -> in_progress -> in_review -> done (or blocked) |

## Integration

- **Before:** `writing-prds` (Gate A), design skills (`api-design`, `data-modeling`, `backend-architecture`, `frontend-architecture`).
- **After:** `plan-review` (Gate B), then `orchestrating-agents`.
- **Governs steps:** `test-driven-development`, `git-workflow` (commit style), `verification-before-completion`.
- **Assets:** `../superskill/templates/work-order.md`, `../superskill/templates/test-plan.md`, `../superskill/scripts/new.mjs`, `../superskill/scripts/board.mjs`.
- **References:** `references/work-order-example.md`.

---
Adapted from obra/superpowers `writing-plans` (MIT); parallel-lane idea from garrytan/gstack `plan-eng-review` (MIT).
