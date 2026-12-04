# PM: Plan review (Gate B)

Review the design and the plan through several specialist lenses **before** anything is built, decide everything mechanical yourself, and bring the user only the taste and scope calls - in **one** approval. This closes **Gate B: contract freeze**.

Adapted from gstack `/autoplan` and its `/plan-ceo-review`, `/plan-design-review`, `/plan-eng-review`, `/plan-devex-review` (MIT). See `NOTICE.md`.

## When to use

- Size M and L, after the contract and work orders are drafted (`planning.md`), before dispatching implementers.
- Again if the plan changes materially during build (new endpoint, new screen, new dependency).
- Skip for S/XS.

## The Iron Law

```
NO BUILD STARTS UNTIL THE CONTRACT IS FROZEN AND THE PLAN HAS PASSED REVIEW.
```

After freeze, a contract change is a change request: PM approves it, bumps the contract version, and notifies every affected work order.

## The lenses

Run them in this order; each reads the PRD, contract, RFC/ADRs, and work orders. Run a lens only when it applies.

| Lens | Applies when | Asks |
|---|---|---|
| **1. CEO / scope** | always | Is this the right problem and the narrowest wedge? What already exists that we can reuse? What is the 12-month "dream state" and does this step move toward it? What is NOT in scope? Is anything missing that makes the release incomplete (error paths, empty states, migration)? |
| **2. Design** | any UI | Hierarchy, states (empty/loading/error/success), content, a11y (WCAG 2.2 AA), responsiveness, motion budget, "AI slop" check - using `../frontend/ui-taste/GUIDE.md`. Rate 0-10 per dimension and say what a 10 looks like. |
| **3. DevEx** | APIs, SDKs, CLIs, webhooks, anything developers consume | Time to hello world, naming consistency, error messages that say how to fix, docs and examples, idempotency, versioning, pagination (`../backend/api-design.md`). |
| **4. Engineering** | always, last | Architecture and data flow (draw it), boundaries and coupling, failure modes and recovery, security (`../backend/security.md`), data migrations, performance hot paths and budgets, test plan coverage (every flow and branch maps to a test), observability, rollback. |

Engineering runs last because it must check the changes the other lenses recommend.

## Classify every finding

| Class | Meaning | What you do |
|---|---|---|
| **Mechanical** | One clearly right answer (missing error case, inconsistent name, missing index, missing test) | Fix the plan silently; log it |
| **Taste** | Reasonable options differ (layout choice, borderline scope of 3-5 files, library choice between close peers) | Decide with your recommendation; surface it at the gate as `d<n>` so the user can flip it |
| **User challenge** | The review recommends changing what the user explicitly asked for, or a premise looks wrong | Never auto-decide. Present at the gate as `uc<n>` with the user's original direction, the recommendation, why, and the cost if wrong |

Decision principles, in tie-break order: **completeness** (cover real edge cases), **pragmatic** (the simpler of equivalent options), **reuse** (DRY, existing code), **explicit over clever**, **bias toward action**. Never invent a restriction without a concrete named harm (data loss, security exposure, spend, irreversible action).

## Process

1. **Dispatch reviewers.** With subagents, dispatch one fresh reviewer per applicable lens using `../../prompts/plan-reviewer.md`, passing the lens name and file paths (not pasted content). Without subagents, run each lens yourself in sequence, writing findings before moving on.
2. **Collect findings** as `lens | finding | class | recommendation | cost if ignored`.
3. **Apply mechanical fixes** to the contract, RFC, and work orders. Log each in the decision audit trail (below).
4. **Re-run the engineering lens** on the changed plan if lenses 1-3 changed it.
5. **Run `board.mjs`** again - no missing deps, no cycles.
6. **Present the gate** (one message).
7. **On approval:** set the contract `info.version` and mark it frozen (e.g. `x-status: frozen` and the date), update the plan header, and start `orchestration.md`.

## The gate message

```
Gate B - plan review complete for <feature>

Summary: 1-3 sentences on what will be built and how.
Lenses run: CEO, Design, Eng (DevEx n/a)
Auto-fixed: 9 mechanical findings (see decision log in the plan)

Decisions for you:
  uc1  You asked for X. All reviewers recommend Y because <why>. Cost if we keep X: <cost>.  [keep X / take Y]
  d1   Settings as a modal vs. a page - I chose page (deep-linkable, room to grow). [ok / flip]
  d2   Rate limit 20 invites/hour per workspace (PM call). [ok / change]

Not in scope (confirmed): ...
Risks I am accepting: ...

Reply: "approve" (takes all recommendations), or list changes (e.g. "uc1 keep X, d2 50/hour").
```

Rules: User challenges first; at most ~7 items (if more, the plan is not ready - fix it and re-review); every option states what it costs; never default to a narrowing option without a named harm.

## Decision audit trail

Append to the plan header (or `.superskill/ledger.md`):

```
| # | Lens | Decision | Class | Principle | Rationale | Rejected alternative |
```

## Checklist

- [ ] PRD approved (Gate A) before this review
- [ ] Applicable lenses chosen and run; Eng last
- [ ] Every finding classified; mechanical ones fixed and logged
- [ ] Test plan covers every flow and failure mode
- [ ] Gate message: user challenges first, taste decisions, out-of-scope, accepted risks
- [ ] User approved; contract version set and frozen; board clean

## Red flags

| Thought | Reality |
|---|---|
| "Review slows us down, let's just build" | A plan bug costs minutes to fix now and days after FE and BE built on it. |
| "I'll ask the user about each finding as I go" | Batch. One gate, one approval. |
| "The reviewers want to change the user's request, so I'll do it" | That is a user challenge. Never auto-decide it. |
| "Design lens - it's only an internal tool" | Internal tools still need states, keyboard, and a11y. Run it with the tool register. |
| "We'll tweak the contract during build" | After freeze, changes go through PM as change requests. |
| "Ten taste questions for the user" | Too many decisions means the plan is not ready. Decide more yourself. |

## Outputs

- Reviewed plan, decision audit trail, frozen contract version, user approval recorded.

## Links

- [planning.md](planning.md), [orchestration.md](orchestration.md), [prd.md](prd.md)
- Lenses: [../frontend/ui-taste/GUIDE.md](../frontend/ui-taste/GUIDE.md), [../frontend/frontend.md](../frontend/frontend.md), [../backend/architecture.md](../backend/architecture.md), [../backend/api-design.md](../backend/api-design.md), [../backend/security.md](../backend/security.md)
- Prompt: [../../prompts/plan-reviewer.md](../../prompts/plan-reviewer.md)
