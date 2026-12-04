# Planning - from approved PRD and frozen contract to work orders

Phase 4 of the pipeline. The PM writes a plan header and a set of work orders that a fresh agent - one who has never seen this codebase or conversation - can execute without coming back to ask. The plan records the decisions an implementer cannot make alone; it is not the code.

## Purpose / When to use

- After **Gate A** (PRD approved) and after the Design phase has produced a contract (`docs/superskill/contracts/`), RFC/ADRs as needed.
- Before **Gate B** closes: the plan is reviewed together with the contract (`playbooks/pm/plan-review.md`).
- M work: 2-8 work orders. L work: as many as needed, grouped by milestone. S work: one optional work order, or none.

## Iron Law

```
NO WORK ORDER WITHOUT: EXACT FILES, INTERFACES IT CONSUMES/PRODUCES,
GIVEN/WHEN/THEN ACCEPTANCE, AND A TEST THAT PROVES IT.
A step that decides nothing ("handle edge cases", "add tests", "TBD") is a gap, not a step.
```

## Process

### 1. Scope check

If the PRD covers several independent subsystems, split it into separate plans, each producing working, testable software on its own. Confirm the contract is frozen (or about to be at Gate B); FE and BE do not plan against guesses.

### 2. Map the files

Before writing tasks, list every file to create or modify and its single responsibility. This is where decomposition is locked in.

- One clear responsibility per file; prefer small focused files.
- Split by responsibility, not technical layer; files that change together live together.
- In existing codebases follow established patterns. Do not restructure unilaterally; a split of a file you must touch that has grown unwieldy is fine to include.

### 3. Write the plan header

Plan file: `docs/superskill/prd/<slug>.plan.md`, next to its PRD (work orders themselves live in `docs/superskill/work-orders/`).

```markdown
# <Feature> - Implementation Plan

> Execute with playbooks/pm/orchestration.md. Work orders use checkbox steps.

**Goal:** <one sentence, user-visible outcome>
**Architecture:** <2-3 sentences: shape of the solution, key boundaries>
**Stack:** <languages, frameworks, key libraries - as detected, not wished>
**Spec:** docs/superskill/prd/<slug>.md  |  Contract: docs/superskill/contracts/<slug>.openapi.yaml

## Global Constraints
<one line each, exact values copied verbatim from PRD/contract: version floors,
dependency limits, naming and copy rules, perf budgets, a11y level, security level>

## Review Focus
<the ~5 inputs or failure modes the spec implies but no acceptance criterion covers,
most likely to bite a real user first; each line names the owning work order
that gets a test for it>

## Work orders
| ID | Role | Title | Size | Depends on | Parallel lane |
|----|------|-------|------|------------|---------------|

## Dependency graph
<ASCII or mermaid>
```

Global Constraints bind every work order implicitly; reviewers receive them verbatim.

### 4. Right-size the work orders

A work order is the smallest unit that carries its own test cycle and is worth a fresh reviewer's gate.

- Fold setup, config, scaffolding and docs into the work order whose deliverable needs them.
- Split only where a reviewer could reject one piece while approving its neighbor.
- Each work order ends with an independently testable deliverable.
- One role per work order (frontend | backend | marketing | qa). Cross-role features become a pair linked by the contract.
- Size guide: S = under ~2 hours of agent work, M = half a day. Bigger -> split.

### 5. Write each work order

Create: `node <skill-dir>/scripts/new.mjs wo "<title>" --role backend` -> `docs/superskill/work-orders/WO-xxxx-<slug>.md` from `templates/work-order.md`. Fill the front matter (`id`, `role`, `status`, `priority`, `size`, `depends_on`) and the body:

````markdown
## Goal
Freelancer can send a draft invoice by email.            (one sentence, user-visible)
## Why
PRD docs/superskill/prd/invoicing.md#send-invoice

## Files
- Create: src/invoices/send.ts
- Modify: src/invoices/routes.ts:40-72
- Test:   src/invoices/send.test.ts

## Interfaces
- Consumes: `Invoice` type from WO-0002 (src/invoices/model.ts); contract `POST /invoices/{id}/send`
- Produces: `sendInvoice(id: InvoiceId, actor: UserId): Promise<Result<Invoice, SendError>>`
           `SendError = "NO_CLIENT_EMAIL" | "NOT_DRAFT" | "NOT_FOUND"`

## Acceptance criteria
Given a draft invoice whose client has no email
When POST /invoices/{id}/send
Then 422 problem+json with type ".../no-client-email" and the invoice stays "draft"

## Steps
- [ ] Write failing test `rejects send when client has no email` (asserts 422, type, status unchanged)
- [ ] Run `npm test -- send.test.ts` -> expect FAIL: sendInvoice is not defined
- [ ] Implement `sendInvoice` in src/invoices/send.ts (email via existing `mailer.enqueue`)
- [ ] Run `npm test -- send.test.ts` -> expect PASS
- [ ] Repeat for: happy path, NOT_DRAFT, NOT_FOUND
- [ ] Run full suite `npm test` -> all pass, no new warnings
- [ ] Commit `feat(invoices): send draft invoice by email`

## Out of scope
PDF attachment (WO-0009). Reminder emails.
## Definition of Done
Acceptance criteria pass as tests; contract tests pass; lint/types clean; report filed.
## Test plan
Unit: send.test.ts (4 cases). Contract: invoices.contract.test.ts send endpoint.
````

What a step contains - enough to write exactly one reasonable thing, nothing more:

- **Test step:** test name and assertions with the spec's exact values.
- **Code step:** exact signature (name, params, return type), file, pinned values. The implementer writes the body. Include a body only for an algorithm the signature and tests do not determine, or exact copy the spec fixes.
- **Verification step:** the command and the output that means pass.
- **Reference to another work order:** point at its Interfaces block; do not repeat its code.

TDD is the default for behavior (`playbooks/engineering/tdd.md`): failing test -> see it fail -> minimal code -> see it pass -> commit. Marketing work orders replace code steps with deliverable steps (copy deck keys, assets) and a review checklist as the "test".

### 6. Dependencies and parallel lanes

- `depends_on` only for real producer -> consumer edges (an interface, a migration, a copy key). Not for "feels earlier".
- Once the contract is frozen, FE and BE run in **parallel lanes**: FE builds against a mock/stub generated from the contract; BE implements the contract; a final integration work order swaps mock for real and runs e2e.
- Marketing runs its own lane from positioning to launch assets.
- Work orders in different lanes must touch disjoint files. If two need the same file, sequence them or move the shared piece into its own earlier work order.

```
WO-0001 BE schema+migration --> WO-0003 BE send endpoint --+
WO-0002 FE contract mock    --> WO-0004 FE send flow -------+--> WO-0006 integration + e2e
WO-0005 MKT copy deck keys  --> WO-0004 (consumes copy keys)
```

Check the board: `node <skill-dir>/scripts/board.mjs` (kanban view, dependency check, cycle detection, "ready to start" list; `--json` for machine use). Fix any cycle or dangling dependency before Gate B.

### 7. Self-review the plan

1. **Spec coverage:** every PRD story and acceptance criterion maps to a work order. Gaps -> add the work order.
2. **Step scan:** no step that decides nothing; no step that is a full transcript of code.
3. **Type consistency:** names and signatures in later work orders match what earlier ones produce (`clearLayers` vs `clearFullLayers` is a bug).
4. **Review Focus:** each line has an owning work order with a test for it. An empty section means you checked, not skipped.
5. **Proportion:** a plan several times longer than the code it describes has written the code. Replace bodies with signatures and test assertions.
6. **Board:** `board.mjs` shows no cycles, and the first ready set is non-empty.

Fix inline; no need to re-review after fixing.

### 8. Hand-off

The plan and contract go through `playbooks/pm/plan-review.md` and close **Gate B** with one user approval. Then execute with `playbooks/pm/orchestration.md`. Without subagents, execute the same work orders yourself in dependency order, wearing each role's hat; reviews and gates still apply.

## Red flags

| Thought | Reality |
|---|---|
| "The implementer will figure out the file layout" | Then two implementers will figure it out differently. Decide it here. |
| "Step: add appropriate validation" | Decides nothing. Name the rule, the error, the test. |
| "I'll paste the whole implementation into the plan" | A plan longer than the code is a transcript. Signatures and assertions. |
| "FE can start, the API is roughly known" | Roughly known APIs drift. Freeze the contract, generate the mock. |
| "These two can run in parallel" (same file) | They will conflict. Sequence or split the shared piece. |
| "Tests are a separate work order at the end" | Tests ship with the behavior they prove. |
| "WO-0007 depends on everything, to be safe" | False edges kill parallelism. Only real producer -> consumer edges. |

## Outputs

- `docs/superskill/prd/<slug>.plan.md` (header, Global Constraints, Review Focus, index, graph)
- `docs/superskill/work-orders/WO-xxxx-*.md`, one per unit
- Clean `board.mjs` output (no cycles, ready set listed)

## Related

- `playbooks/pm/prd.md` - the spec the plan argues from
- `playbooks/pm/plan-review.md` - review before Gate B
- `playbooks/pm/orchestration.md` - executing the work orders
- `playbooks/engineering/tdd.md` - step style for behavior
- `playbooks/backend/api-design.md` - the frozen contract and mock server
- `templates/work-order.md`, `scripts/new.mjs`, `scripts/board.mjs`

---
Adapted from obra/superpowers `writing-plans` (MIT); parallel-lane table idea from garrytan/gstack `plan-eng-review` (MIT).
