# Plan review - four lenses before anything is built

The last step of **Gate B**. Before any implementer starts, the PRD, contract and plan are reviewed through up to four lenses - scope (CEO), design, engineering, developer experience - and every finding is decided. Routine calls are made by the PM; only taste and scope calls reach the user, together, in **one** approval.

## Purpose / When to use

- M and L work, after `playbooks/pm/planning.md` produced the plan and work orders, with the contract ready to freeze.
- Re-run a single lens when a plan changes materially mid-build (e.g. new endpoint -> eng + devex).
- Fast path: if the plan touches 3 files or fewer and nothing risky (auth, money, migrations, data deletion, multi-service boundaries), skip to a focused eng lens only, and say so.

## Iron Law

```
NO IMPLEMENTER STARTS UNTIL EVERY LENS HAS RUN, EVERY FINDING HAS A DECISION,
AND THE USER HAS APPROVED THE GATE B BRIEF ONCE.
Mechanical calls: PM decides silently and logs. Taste calls: PM decides and surfaces.
Scope/premise changes: never auto-decided - the user approves each.
```

## Order and applicability

Run strictly in this order; eng is always last because it must review the plan as the other lenses changed it.

| # | Lens | Runs when | Reviewer |
|---|---|---|---|
| 1 | CEO / scope | Always | PM (or `prompts/plan-reviewer.md` with lens=ceo) |
| 2 | Design | Plan has UI | Frontend + `playbooks/frontend/ui-taste/GUIDE.md` (lens=design) |
| 3 | DevEx | Plan exposes an API, SDK, CLI, webhook, or config others consume | Backend (lens=devex) |
| 4 | Eng | Always, last | Backend/Frontend lead (lens=eng) |

With subagents, dispatch one fresh reviewer per lens using `prompts/plan-reviewer.md`, passing: the lens name, paths to PRD, contract, plan and work orders, and the Global Constraints. Sequential, not parallel - each lens reads the previous lens's decisions. Without subagents, wear each hat in turn and write each lens's output before starting the next.

## Lens 1 - CEO / scope

Questions: Is this the right problem? Does the plan deliver the PRD's goal for the user, or just the features? What is the 12-month ideal, and does this plan move toward it or into a dead end?

1. **Premise check** - re-read the brief's premises; flag any that the design phase disproved.
2. **What already exists** - code, libraries, services that solve part of it. Rebuilding a solved piece is a finding.
3. **Pick a posture** and say which:
   - *Expansion* - the plan is too timid; propose the 10x version for 2x effort.
   - *Selective expansion* - hold scope, offer specific additions with effort and risk.
   - *Hold* - scope is right; harden it (errors, edge cases, observability).
   - *Reduction* - propose the minimum core that still tests the riskiest assumption.
4. **Completeness is coverage** - prefer the option that covers the whole requirement (tests, edge cases, error paths) over a 90% shortcut; at equal coverage choose the smaller diff. No code beyond accepted scope.
5. **Not in scope** - list what was considered and deferred, one line each with why.

Every scope change (add or cut) is a **user challenge**: it goes to the Gate B brief, never auto-applied.

## Lens 2 - Design (UI only)

Use `playbooks/frontend/ui-taste/GUIDE.md` and its review checklist for visual and motion decisions; this lens checks the plan has made them.

Rate the plan 0-10 on each dimension, and for anything below 8 write what a 10 looks like for *this* product, then fix the plan toward it:

| Dimension | A 10 means |
|---|---|
| Information hierarchy | One primary action per screen; the user knows where they are and what to do next |
| States | Empty, loading, error, partial, success, offline - each designed, not defaulted |
| Flows | Every PRD story is a complete path; back, cancel, retry, double-submit handled |
| Responsive | Breakpoints and touch targets planned, not discovered |
| Accessibility | WCAG 2.2 AA: keyboard path, focus order, labels, contrast, motion preference |
| Consistency | Uses the existing design system/tokens; new components justified |
| Copy | Copy deck keys exist for every string; error messages say what to do next |

Visual taste choices (style direction, motion level) are **taste** decisions for the brief.

## Lens 3 - DevEx (APIs, SDKs, CLIs)

Walk the developer journey: discover -> install/auth -> first successful call -> integrate -> debug -> upgrade.

- **Time to first success**: count the steps from zero to one working call. Target: minutes, without reading more than one page.
- **Defaults and escape hatches**: opinionated defaults, every default overridable.
- **Errors as next steps**: every error names what went wrong and what to do (RFC 9457 problem details for HTTP; actionable CLI messages with exit codes). An agent hitting the error unattended should know the safe next command.
- **Consistency**: naming, pagination, filtering, idempotency and versioning follow `playbooks/backend/api-design.md` everywhere.
- **Agents are users too**: non-interactive flags, structured (`--json`) output, layered `--help`.
- **Upgrade safety**: versioning and deprecation policy stated; breaking changes called out.
- **Docs and examples**: a copy-paste example that works in context (real auth, real errors) is part of scope.

## Lens 4 - Engineering (always last)

1. **Scope challenge** - minimum change that meets the goal; what can be deferred without blocking it. Count changed files and new services/modules; 8+ files or 2+ new services -> look for a smaller arrangement that keeps the same features and contract.
2. **Architecture** - boundaries, coupling, single points of failure, security boundaries (authn/authz, data access, secrets). For any new module or service, ask for a second, structurally different shape and pick the one that hides more behind a smaller interface. Screen for: shallow modules, one decision living in two places, modules split by execution order rather than knowledge, two ways to do one task, hand-synced lists.
3. **Data flow** - ASCII diagram for each new flow: inputs, transformations, storage, outputs. Migrations are expand/contract (`playbooks/backend/data.md`).
4. **Edge cases and failure modes** - for each new path: happy, empty/zero, invalid, unauthorized, upstream error/timeout, concurrent/double request, partial failure. For each, name the handler, what the user sees, and the test. A failure with **no test, no handling, and silent to the user** is a critical gap.
5. **Test plan** - which tests prove each acceptance criterion (unit, contract, integration, e2e), which Review Focus lines got tests, regression tests for touched behavior. Write it to the plan or `templates/test-plan.md`.
6. **Performance** - N+1 queries, unbounded queries or caches, missing indexes, blocking calls without timeouts; state the scale or say unknown - never invent benchmarks.
7. **Operability** - logs/metrics/traces for new paths, feature flag and rollback plan, dashboards and alerts are launch scope (`playbooks/backend/operations.md`).
8. **Parallelization** - confirm lanes from the plan touch disjoint modules; flag shared-module conflicts.

## Classifying and deciding findings

| Class | Definition | Who decides | Where it shows |
|---|---|---|---|
| Mechanical | One clearly right answer (missing test, missing error state, typo in contract) | PM, silently | Applied to plan; logged |
| Taste | Reasonable options are close (naming, component choice, borderline scope of 3-5 files) | PM decides, explains | Gate B brief, "calls I made" |
| User challenge | Changes the user's stated direction, a premise, or scope | User only | Gate B brief, needs approval |

Decision principles, in order: completeness (cover the requirement), pragmatic (cleaner equivalent wins), reuse (DRY with proven callers), explicit over clever, bias to action. Never invent a restriction without a concrete, named harm (data loss, security exposure, spend, public exposure).

Log every decision in the plan file:

```markdown
## Decision log (plan review)
| # | Lens | Finding | Class | Decision | Why | Rejected option |
|---|------|---------|-------|----------|-----|-----------------|
```

## Gate B - one approval

After eng closes, freeze the contract and present a single brief:

```
Gate B - ready to build <feature>
Contract: docs/superskill/contracts/<slug>.openapi.yaml (frozen on approval)
Plan: docs/superskill/prd/<slug>.plan.md - <n> work orders, <k> parallel lanes
Lenses run: CEO (<posture>), Design (<avg score>/10), DevEx (<ran/skipped>), Eng
Needs your decision:
  uc1. <scope/premise change> - recommend <x> because <y>; cost if wrong <z>
Calls I made (check while reading):
  d1. <taste call> - <why>
Critical gaps fixed: <count>   Deferred (not in scope): <list>
Reply: approve | approve with changes (uc1=b) | revise <what>
```

On approval: mark the contract frozen (front matter / ledger), set work orders to ready, ledger line `Gate B: approved <date>`, then `playbooks/pm/orchestration.md`. Contract changes after Gate B are change requests: PM ruling if additive and backward compatible, user approval if breaking.

## Red flags

| Thought | Reality |
|---|---|
| "The plan is obviously fine, skip the review" | Fast path exists for tiny plans; everything else gets the lenses. |
| "I'll ask the user about each finding as I go" | One brief, one approval. Decide mechanical calls yourself. |
| "This scope cut is clearly right, I'll just apply it" | Scope changes are user challenges. Surface them. |
| "Design review = make it pretty" | It is states, flows, a11y and copy. Visual taste is one line of it. |
| "No UI, so no DX either" | APIs and CLIs have users. Run devex. |
| "Run the eng lens first, it's the important one" | Eng runs last, on the plan the other lenses changed. |
| "Add a rate limiter just in case" | No restriction without a named harm. |

## Outputs

- Decision log in the plan file; updated plan, work orders and test plan
- Frozen contract; Gate B approval recorded in the ledger

## Related

- `playbooks/pm/planning.md` - produces what this reviews
- `playbooks/pm/orchestration.md` - what happens after Gate B
- `playbooks/frontend/ui-taste/GUIDE.md` - design lens source
- `playbooks/backend/api-design.md`, `playbooks/backend/architecture.md`, `playbooks/backend/data.md`
- `prompts/plan-reviewer.md`, `templates/test-plan.md`

---
Adapted from garrytan/gstack `autoplan`, `plan-ceo-review`, `plan-design-review`, `plan-devex-review`, `plan-eng-review` (MIT).
