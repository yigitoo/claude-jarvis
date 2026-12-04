# PM: Planning (work orders)

Turn an approved PRD and a frozen contract into **work orders**: small, ordered, independently testable tasks that any agent can execute without having seen the conversation.

Adapted from superpowers `writing-plans` (plan header, Files / Interfaces / steps, right-sizing, self-review). See `NOTICE.md`.

## When to use

- After Gate A (PRD approved) and the design phase, before Gate B is closed (the plan is part of what `plan-review.md` reviews).
- Size M and L. For S, a single work order (or none) is enough.

## Inputs

- `prd/<slug>.md` (approved) - story IDs and acceptance criteria.
- `contracts/<slug>.openapi.yaml` (+ event schemas, copy deck) - the interfaces everyone builds against.
- `rfc/` and `adr/` decisions; `detect-stack.mjs` output; project conventions (CLAUDE.md / AGENTS.md).

## The Iron Law

```
NO WORK ORDER WITHOUT TESTABLE ACCEPTANCE CRITERIA AND EXACT INTERFACES.
```

The implementer sees only their work order. Anything they need to know about neighbors - endpoint shapes, type names, copy keys, file paths - must be in it.

## Process

### 1. Write the plan header

Create `docs/superskill/work-orders/README.md` for the PRD (or a section in the PRD) with:

```
# <Feature> - Plan
Goal:            one sentence, user-visible
Architecture:    2-3 sentences (link RFC/ADRs)
Stack:           key technologies (from detect-stack)
PRD:             prd/<slug>.md      Contract: contracts/<slug>.openapi.yaml
Global constraints:
  - exact project-wide rules copied verbatim (versions, a11y level, error format, naming, copy rules)
Review focus:
  - up to 5 inputs or failure modes the PRD implies but no story tests (e.g. unicode names, concurrent edits, expired invites) - each assigned to the WO that owns it
```

### 2. Map the files and boundaries

Before cutting tasks, list which modules/files will be created or modified and what each is responsible for. Files that change together live together; split by responsibility, not by layer. In existing codebases follow established patterns.

### 3. Cut work orders

Create each with `node <skill-dir>/scripts/new.mjs wo "<title>" --role <frontend|backend|marketing|qa>` -> `docs/superskill/work-orders/WO-0001-<slug>.md` (template: `../../templates/work-order.md`).

Frontmatter:

```yaml
id: WO-0003
title: Invite endpoint
role: backend          # frontend | backend | marketing | qa
status: todo           # todo | in_progress | review | done | blocked
priority: P1           # P0 (blocker) .. P3 (nice to have)
size: S                # XS | S | M | L
depends_on: [WO-0001]
prd: prd/team-invites.md#s3
contract: contracts/team-invites.openapi.yaml#/paths/~1invites/post
```

Body sections: **Goal**, **Why** (PRD link), **Contract / interfaces** (Consumes / Produces with exact signatures, endpoints, types, copy keys), **Files** (create / modify / test), **Acceptance criteria** (Given/When/Then copied from the PRD and made concrete), **Out of scope**, **Definition of Done**, **Test plan**, **Steps** (checkbox list).

### 4. Right-size each work order

- A work order is the smallest unit that carries its own test cycle and is worth an independent review.
- Fold setup, config, scaffolding, and docs into the WO whose deliverable needs them.
- Split only where a reviewer could reject one part while approving its neighbor.
- Target size S (a focused diff a reviewer can hold in their head). An L work order is a plan smell - split it.

### 5. Write steps that decide things

Each step is one action with a checkable result, TDD-shaped:

```
- [ ] Write failing test `invites.create rejects existing member (409)` in tests/invites.test.ts
- [ ] Run `npm test -- invites` - expect FAIL ("409 expected, got 201")
- [ ] Implement `createInvite(workspaceId: string, email: string): Promise<Invite>` in src/invites/service.ts
- [ ] Run `npm test -- invites` - expect PASS
- [ ] Commit `feat(invites): reject invites for existing members`
```

A step is done when the implementer can write exactly one reasonable thing from it. "Handle edge cases", "add validation", "TBD" decide nothing - replace them. Do not write full function bodies either: a plan longer than the code is a transcript.

### 6. Sequence and parallelize

- Contract-first WOs (schema, mock server, generated client) come first.
- Once the contract is frozen, **frontend builds against mocks in parallel with backend**. Marketing WOs (copy deck, landing page, launch assets) run in parallel from the start.
- Put integration and end-to-end QA WOs last, depending on both sides.
- Run `node <skill-dir>/scripts/board.mjs` to check for missing dependencies and cycles, and to see the "ready to start" list.

### 7. Self-review

Check the plan against the PRD with fresh eyes:

1. **Coverage:** every story and acceptance criterion maps to a WO. List gaps and add WOs.
2. **Interface consistency:** names and types match across WOs (`clearLayers()` in one, `clearAllLayers()` in another is a bug).
3. **Review focus:** each listed failure mode has a test in its owning WO.
4. **Step scan:** no step that decides nothing; no step that is the code itself.
5. **Proportion:** WO count fits the size (M: 2-8; L: more, grouped into milestones).

Then hand the plan to `plan-review.md` for the multi-lens review that closes Gate B.

## Checklist

- [ ] Plan header with global constraints and review focus
- [ ] File/boundary map
- [ ] Every WO: frontmatter complete, Consumes/Produces exact, Given/When/Then, DoD, test plan, steps
- [ ] Contract WOs first; FE and BE parallel after freeze; MKT parallel; QA last
- [ ] `board.mjs` shows no missing deps and no cycles
- [ ] Self-review done; gaps fixed

## Red flags

| Thought | Reality |
|---|---|
| "The implementer will figure out the interface" | Two implementers will figure out two interfaces. Write it. |
| "One big WO is simpler" | It is unreviewable. Split where a reviewer could reject half. |
| "Tests are a separate WO at the end" | Tests are steps inside every WO (`../engineering/tdd.md`). |
| "Frontend waits for the backend" | Not after contract freeze. Mock from the contract. |
| "Let me paste the whole PRD into each WO" | Link it; copy only the criteria and interfaces that WO needs. |
| "I'll write the code in the plan to be safe" | Signatures, test names, assertions. Not bodies. |

## Outputs

- `docs/superskill/work-orders/WO-*.md`, a plan header, a clean `board.mjs` run.
- Next: [plan-review.md](plan-review.md) (Gate B), then [orchestration.md](orchestration.md).

## Links

- [prd.md](prd.md), [prioritization.md](prioritization.md), [orchestration.md](orchestration.md)
- [../engineering/tdd.md](../engineering/tdd.md), [../backend/api-design.md](../backend/api-design.md), [../frontend/frontend.md](../frontend/frontend.md)
- Template: [../../templates/work-order.md](../../templates/work-order.md), [../../templates/test-plan.md](../../templates/test-plan.md)
