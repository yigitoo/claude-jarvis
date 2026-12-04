# Engineering lens (always, always last)

Part of `plan-review`. Reviews the plan as the earlier lenses left it. The question: will this work, fail safely, be testable, and be operable - with the smallest structure that does so?

## Inputs

Contract, plan header (Global Constraints, Review Focus), every work order, the code the plan touches, ADRs, `board.mjs` output.

## 1. Scope challenge

- Minimum change that meets the goal; what can be deferred without blocking it.
- Count files changed and new modules or services. **8+ files or 2+ new services** -> look for a smaller arrangement that keeps the same features and contract.
- Any new dependency: why not the standard library or an existing dependency? Maintenance, license, size, security record.

## 2. Architecture

- Boundaries, coupling, single points of failure, security boundaries (authn, authz, data access, secrets).
- For any new module or service, sketch a second, structurally different shape and keep the one that hides more behind a smaller interface.
- Screen for: shallow modules (interface as complex as the implementation), one decision living in two places, modules split by execution order instead of knowledge, two ways to do one task, hand-synced lists.
- Reversibility: rate 1 (one-way door) to 5 (trivially reversible). One-way doors (schema, public API, data deletion) get extra scrutiny and an ADR.

## 3. Data flow

For each new flow, an ASCII diagram with shadow paths:

```
Stripe webhook -> verify signature -> parse event -> find invoice -> mark paid -> 200
                  | bad sig: 400       | unknown type: 200 + log  | not found: 200 + log
                                                     | already paid: no-op, 200
```

For each node: what happens on nil/empty, wrong type, too large, timeout, duplicate, conflict, stale data? Is it tested? Migrations are expand/contract (`data-modeling`).

## 4. Error and rescue map

The section that catches silent failures. For every new codepath that can fail:

```
CODEPATH                 | WHAT CAN GO WRONG            | ERROR
-------------------------|------------------------------|-------------------
reminders job: send      | mail provider 5xx            | MailProviderError
                         | client email missing         | (validation)
                         | invoice paid mid-run         | (state race)

ERROR              | RESCUED? | RESCUE ACTION                    | USER SEES
-------------------|----------|----------------------------------|-------------------------------
MailProviderError  | Y        | retry 3x with backoff, then mark | "Not delivered - retrying"
missing email      | Y        | skip + record reason             | "Add an email for Acme Ltd..."
paid mid-run       | N <- GAP | -                                | duplicate reminder <- BAD
```

Rules: catch-all handlers are a smell - name the errors. Every rescued error retries with backoff, degrades with a user-visible message, or re-raises with context. Swallow-and-continue is almost never right. For LLM calls, treat malformed output, empty output, invalid structured output and refusals as distinct failures (`building-ai-features`). **A failure with no test, no handling, and silent to the user is a critical gap** - fix it before Gate B.

## 5. Edge cases and concurrency

For each new path: happy, empty/zero, invalid, unauthorized, upstream error/timeout, concurrent or double request, partial failure. For each: handler, what the user sees, the test.

For flows that share mutable state (job + webhook + button all touching invoice status): state the invariant ("never send a reminder for a paid invoice"), show both completion orders at each await, and name the mechanism that prevents the bad order (transaction, row lock, unique constraint, compare-and-set). "Single-threaded" is not a mechanism across awaits. The regression test pauses one operation at the race point and lets the other complete.

## 6. Test plan

- Which tests prove each acceptance criterion (unit, contract, integration, e2e)?
- Which Review Focus lines got tests, and in which work order?
- Regression tests for touched behavior.
- Flakiness risks: time, randomness, network, ordering - each needs a fake clock, seed or stub.
- Ask: what is the test that would make you confident shipping at 2 am on a Friday? What would a hostile QA engineer write?

Write it into the plan, or `../superskill/templates/test-plan.md` (path relative to the skill folder) via `node ../superskill/scripts/new.mjs test-plan "<slug>"` for L.

## 7. Performance

N+1 queries, unbounded queries or caches, missing indexes for new queries, blocking calls without timeouts, job payload and runtime at worst case, connection pool pressure. State the expected scale, or say "unknown" - never invent benchmarks. See `performance-optimization`, `scalability`.

## 8. Security

Attack surface (new endpoints, params, files, jobs), input validation, authorization per resource (no IDOR), secrets from the environment only, injection (SQL, command, template, prompt), webhook signature checks, audit logging for sensitive actions. Likelihood and impact per finding. See `security-hardening`, `threat-modeling`.

## 9. Operability and rollout

- Logs at entry, exit and each significant branch, with ids; metrics that say working vs broken; traces across job and webhook boundaries; alerts and dashboards are launch scope (`operations-sre`).
- Feature flag for risky paths; rollback steps written; migration order (expand before code, contract after); what breaks while old and new code run side by side during deploy.
- Debuggability: could you reconstruct a reported bug three weeks later from logs alone?

## 10. Parallelization

Confirm lanes touch disjoint files and modules; flag shared-module conflicts; check `board.mjs` exits 0 and the ready set is what the lanes assume.

## Classifying eng findings

- Missing test, missing handler, missing index, wrong dependency edge -> **mechanical**.
- Two sound designs with similar cost -> **taste**.
- A finding that requires changing the contract after design, or dropping a story -> **user challenge** (or a PM ruling if additive and backward compatible).

## Red flags

- "Errors are handled" with no map.
- A race dismissed with "it's unlikely".
- A new service where a module would do.
- Performance claims with invented numbers.
- No rollback for a migration.
