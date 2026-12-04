# Code review (the review panel)

**Purpose:** catch what passes CI but breaks production - spec drift, security holes, data loss, slow queries, inaccessible UI - before it merges. And receive review without either caving or getting defensive.
**Owner:** QA/Review role (a fresh reviewer agent per work order, then a panel for the whole branch). Implementers own *receiving* review.
**Adapted from:** obra/superpowers `requesting-code-review` / `receiving-code-review` and gstack `/review` (fix-first, specialist "review army") - both MIT, see `NOTICE.md`.

## When to use

- After every work order (task review: spec compliance + quality) - mandatory for S and up
- Before merging a branch / Gate C (whole-branch panel review)
- When the user says "review / audit this"
- When you receive review comments (section "Receiving review")

## The Iron Law

```
REVIEW THE DIFF, NOT THE REPORT
```

The implementer's report is a set of claims. Verify each against the code. A stated rationale ("kept it simple on purpose") never downgrades a finding.

## Two passes, in order

1. **Spec compliance** - against the work order, PRD section and frozen contract:
   - **Missing:** an acceptance criterion not implemented, or claimed but absent
   - **Extra:** unrequested features, options, abstractions (scope creep is a finding)
   - **Misunderstood:** right feature, wrong behavior; contract field names/types/status codes differ from the spec
2. **Quality** - only after spec passes. Run the lenses that apply to the diff.

## The panel - specialist lenses

Pick lenses by what the diff touches. For a small diff one reviewer runs the relevant lenses in sequence; for a large branch, dispatch one reviewer per lens in parallel (`../../prompts/reviewer.md` with a `{{lens}}`), then merge and dedupe.

| Lens | Look for |
|---|---|
| **Correctness & concurrency** | Off-by-one, null/undefined paths, error handling that swallows, race conditions, missing transactions, non-idempotent retries, time zone/DST, float money, unbounded loops, wrong exit codes |
| **Security** | AuthZ on every endpoint and object (A01 Broken Access Control, incl. SSRF), injection (A05), secrets in code/logs, unsafe deserialization, missing CSRF/CORS rules, insecure defaults (A02), new deps and lockfile changes (A03 Supply Chain), exception paths that fail open (A10). Checklist: [../backend/security.md](../backend/security.md) |
| **Data & migrations** | Destructive or locking migrations, missing expand/contract steps, backfills without batching, missing indexes for new queries, N+1, nullable changes, PII retention. See [../backend/data.md](../backend/data.md) |
| **Performance** | Hot-path allocations, sync I/O, unpaginated lists, cache invalidation, bundle size growth, unoptimized images, layout shift, long tasks hurting INP |
| **UX & accessibility** | All states (empty/loading/error/success), keyboard and focus, labels, contrast, reduced motion, copy matches the copy deck, ui-taste review checklist ([../frontend/ui-taste/references/review-checklist.md](../frontend/ui-taste/references/review-checklist.md)) |
| **API & DX** | Contract-first adherence, RFC 9457 error shape, pagination, versioning, breaking changes, naming consistency ([../backend/api-design.md](../backend/api-design.md)) |
| **Tests** | Tests assert behavior not mocks, acceptance criteria covered, TDD evidence present, no `.skip`/`.only`, deterministic waits |
| **Maintainability** (advisory) | Unclear names, dead code, duplication, files growing too large. Never blocking on its own |

## Severity and blocking rule

| Severity | Meaning | Blocks merge? |
|---|---|---|
| **Critical** | Would fail a test, break production, lose/corrupt data, leak secrets/PII, bypass auth, or break the contract | Yes |
| **Important** | Real bug or spec gap with limited blast radius; missing test for an acceptance criterion | Yes, unless the PM records a ruling |
| **Minor** | Improvement with clear value, not a bug | No - follow-up |
| **Nit** | Style/preference | No - mention once or drop |

A blocking finding needs **evidence**: exact `path:line`, the quoted code, a reachable trigger (input or sequence that hits it), and confirmation that callers/validators/types do not already prevent it. Speculation is not a blocker. One root cause = one finding (list secondary locations).

## Fix-first classification

Each finding is marked:

- **AUTO-FIXED** - obvious, local, behavior-preserving or clearly correct (missing null check with a test, wrong status code vs contract, typo in copy key, missing `aria-label`). The reviewer or implementer fixes it, adds/updates a test, re-runs checks, and lists it.
- **ASK** - involves a trade-off, scope, product behavior, architecture, data shape or anything irreversible. Goes to the PM, who rules (and logs it) or batches it for the user at the next gate.

Never auto-fix: auth/permission logic changes, migrations, public API changes, deletions of user data paths, dependency upgrades.

## Review output format

```text
Review: WO-0012 (base abc123..head def456)
Spec compliance: PASS | FAIL
  - Missing: AC3 "rate limit returns 429" not implemented (src/api/limit.ts has no 429 path)
Quality: 1 critical, 2 important, 1 minor
  [CRITICAL][security] src/api/orders.ts:44 - GET /orders/{id} returns any user's order;
     no ownership check. Trigger: user B requests A's id. Fix: scope query by user_id. -> ASK
  [IMPORTANT][correctness] src/lib/money.ts:12 - float arithmetic on cents. -> AUTO-FIXED (+test)
Verdict: CHANGES_REQUIRED | APPROVED | APPROVED_WITH_FOLLOW_UPS
```

Fix loop: implementer fixes -> reviewer re-reviews only the delta -> max **3 rounds**; still failing -> PM re-scopes or escalates ([../pm/orchestration.md](../pm/orchestration.md)).

## Receiving review

```
READ all items -> UNDERSTAND (restate or ask) -> VERIFY against the code
-> EVALUATE for this codebase -> RESPOND (fix or reasoned pushback) -> IMPLEMENT one at a time, test each
```

- Any item unclear? Ask about it **before** implementing any of them - items are often related.
- Verify the reviewer's claim yourself. Reviewers are wrong sometimes too.
- Push back with technical reasons when a suggestion breaks behavior, lacks context, conflicts with an ADR or the user's decisions, or is YAGNI (grep for real usage first).
- No performative agreement ("Great point!", "You're absolutely right!"). State the fix: "Fixed: scoped query by user_id, test added in orders.test.ts".
- Order: blockers (security, breakage) -> simple fixes -> complex fixes. Re-run the suite after each.
- If you pushed back and were wrong: say so in one line and fix it.

## Red flags

| Thought | Reality |
|---|---|
| "The report says tests pass, so it's fine" | Do not trust the report. Read the diff. |
| "CI is green" | CI does not check authorization, migrations under load, or copy. |
| "It's a small diff" | Small diffs ship auth bugs too. Run the security lens. |
| "I'll flag everything to be safe" | Noise hides the real blocker. Evidence or drop it. |
| "Reviewer said so, implement it" | Verify first. Push back with reasons when wrong. |
| "I'll fix these 6 comments in one go" | One at a time, test each. |

## Outputs

- Review verdict appended to `.superskill/reports/WO-xxxx.md` (or a PR review)
- AUTO-FIXED list with tests; ASK list for the PM's rulings
- Whole-branch panel summary in the PR body check record (`../../templates/pr-body.md`)

## Links

[verification.md](verification.md) | [qa.md](qa.md) | [git-workflow.md](git-workflow.md) | [../pm/orchestration.md](../pm/orchestration.md) | reviewer prompt [../../prompts/reviewer.md](../../prompts/reviewer.md)
