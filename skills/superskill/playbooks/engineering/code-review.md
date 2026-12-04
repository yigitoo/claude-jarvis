# Code Review

## Purpose / When to use

Find the bugs that pass CI and break production - and say nothing about the rest. A review is a filter, not a style essay: every finding must be real, located, and worth the author's time.

Use:

- **Per work order**, after the implementer reports (mandatory in `playbooks/pm/orchestration.md`).
- **Before merge** of a branch or PR - a whole-branch review after all work orders land.
- **On request** ("review this", "audit this PR").
- **When stuck** - a fresh pair of eyes on a design or a stubborn bug.

This playbook has two halves: **requesting / performing** a review, and **receiving** one.

## Iron Law

```
NO FINDING WITHOUT A FILE:LINE AND A REASON IT MATTERS.
NO MERGE WITH AN OPEN CRITICAL.
```

## Part 1 - Requesting a review

The reviewer gets crafted context, never your session history:

| Give the reviewer | Source |
|---|---|
| What was asked | Work order path (`docs/superskill/work-orders/WO-xxxx-*.md`), PRD section, contract path |
| What the author claims | Report path (`.superskill/reports/WO-xxxx.md`) |
| The change | `BASE_SHA` and `HEAD_SHA` (`git merge-base origin/main HEAD` for a branch), optionally a diff file |
| Binding constraints | Global constraints from the plan (exact values, formats, invariants) |
| Which lenses | Selected from the panel below by what the diff touches |

Dispatch with `prompts/reviewer.md` (subagent) or wear the reviewer hat yourself with the same steps. The author never reviews their own work as the official review; self-review is a separate step before reporting.

## Part 2 - Performing a review

### Pass 1 - Spec compliance (does it do what was asked?)

Do not trust the report. Read the diff and check:

- **Missing** - acceptance criteria not implemented, or claimed without code/tests behind them.
- **Extra** - unrequested features, speculative options, scope creep.
- **Misunderstood** - right feature, wrong behavior; contract violated (paths, fields, status codes, error types, copy keys).
- **Scope drift** - files changed that the work order did not mention, with no reason in the report.

Spec failures are reported first: no point polishing code that does the wrong thing.

### Pass 2 - Quality, through the review panel

Select lenses by what the diff touches. For larger diffs (roughly 200+ changed lines, or touching auth, money or data), run lenses as parallel reviewer subagents with fresh context, then merge.

| Lens | Run when | Looks for |
|---|---|---|
| **Correctness & concurrency** | Always | Wrong logic, off-by-one, null/empty/zero paths, unhandled errors, swallowed exceptions, read-check-write races, non-atomic status transitions, find-or-create without a unique index, missing idempotency on retried operations, new enum values not handled by every consumer, time zones |
| **Security** | Auth, input handling, files, URLs, secrets, any backend change | Broken access control (missing ownership/tenant checks), injection (SQL, shell, template), XSS via raw HTML rendering, SSRF on user/LLM-supplied URLs, secrets in code or logs, weak crypto/randomness, unsafe deserialization, untrusted LLM output written to DB or executed, dependency additions. Map to `playbooks/backend/security.md` |
| **Data & migrations** | Schema, migrations, backfills, data writes | Irreversible or data-losing migrations, NOT NULL without backfill, long locks / non-concurrent index builds on big tables, expand/contract order broken (old code vs new schema during deploy), missing indexes for new queries, bypassed validations. See `playbooks/backend/data.md` |
| **API contract** | Endpoints, events, SDKs | Response differs from `docs/superskill/contracts/`, breaking change without version, error bodies not RFC 9457, pagination/idempotency rules ignored, exit code 0 on failure in CLIs |
| **Performance** | Backend queries, loops, frontend bundles/renders | N+1 queries, unbounded queries/lists, O(n^2) on user-sized data, missing caching where the PRD has numbers, heavy dependencies added to the client bundle, layout shift, blocking work on the main thread |
| **UX & accessibility** | Any UI change | All states present (loading, empty, error, success, partial), WCAG 2.2 AA (names/labels, keyboard, focus visible and not obscured, contrast, target size), destructive actions confirmed, copy matches the deck, visual choices consistent with `playbooks/frontend/ui-taste/GUIDE.md` |
| **Tests** | Always | Behavior untested, tests asserting mocks, tests that cannot fail, missing edge/error cases from the acceptance criteria, flaky patterns (sleeps, real network), noisy output |
| **Clean code** | Always for source code | DRY/SOLID per `playbooks/engineering/clean-code.md`: re-declared contract types, duplicated helpers/constants, fat route handlers, repeated `switch` on the same kind, concrete I/O deep in domain logic, files > ~300 lines, `any`, one-implementation abstractions, misleading names. Tag each finding with the principle violated |
| **Second model** (optional) | High-risk diffs, if another model or CLI is available | An independent adversarial pass with the same inputs: "think like an attacker and a chaos engineer". Disagreements go to the merge step, not straight into findings |

Rules for every lens:

- Read the diff once; inspect code outside it only to check a named risk (callers of a changed function, consumers of a new enum value, the other side of a lock).
- Review is read-only on the author's checkout. Fixes happen in the fix step.
- Never block on speculation, style preferences, invented restrictions, or issues that already exist untouched outside the diff (note those as follow-ups).

### Evidence gate for blocking findings

A finding may be **Critical** only if all four hold:

1. Exact `path:line` (not just a file).
2. You quoted or re-read the code at that line.
3. A reachable trigger: the input or sequence that causes the failure.
4. You checked the obvious defenses (callers, validators, types, DB constraints) and they do not prevent it.

Fails the gate? It is at most Important with lower confidence, or it is dropped.

### Severity

| Severity | Meaning | Merge? |
|---|---|---|
| **Critical** | Breaks production, loses or corrupts data, leaks secrets/PII, bypasses a security or validation gate, breaks the contract on a shipped path, fails a test | Blocks. Fix before anything else. |
| **Important** | Wrong or fragile behavior, missed acceptance criterion, untested behavior, swallowed errors, duplicated logic blocks, a11y failure on a primary flow | Fix before the work order is DONE. |
| **Minor** | Polish, naming, small simplifications, broader coverage | Optional; record as follow-up if not done. |

One root cause = one finding (list secondary locations). Add a confidence (high/medium) when not obvious.

### Fix-first classification

Each finding is also classified for action:

- **AUTO-FIXED** - mechanical, one clearly right answer, no behavior or scope decision (missing `await`, unparameterized query with an obvious parameterized form, missing index in a new migration, wrong import, typo in a copy key). The fixer applies it, re-runs the covering tests, and lists it as `AUTO-FIXED: file:line - problem -> fix`.
- **ASK** - needs a decision: changes behavior, scope, contract, UX, or has several valid fixes. Batched into **one** question to the PM (or the user, if it touches a gate decision). Each ASK carries a recommended option.

In orchestrated work the reviewer reports; the implementer (resumed with findings) does the AUTO-FIXED items and the PM rules on ASK items. In a solo review you may apply AUTO-FIXED items yourself after the report, in a separate commit.

### Output format

```
Review: WO-0007 (base a1b2c3d .. head d4e5f6a)
Spec compliance: PASS | FAIL
  - [Missing] AC-3 "rate limit returns 429 with Retry-After": not implemented (src/api/limits.ts has no 429 path)
Lenses run: correctness, security, api-contract, tests   Skipped: data (no schema change)
Strengths: <specific, 1-3 lines>
Critical:
  - src/billing/charge.ts:88 - charge retried without idempotency key; network retry double-charges. Trigger: timeout after provider accepts. Fix: pass Idempotency-Key from order id.  [ASK - contract change]
Important:
  - src/billing/charge.ts:120 - provider error swallowed, returns 200.  [AUTO-FIX - rethrow as 502 problem+json]
Minor:
  - ...
Verdict: APPROVED | CHANGES_REQUESTED
```

`APPROVED` requires spec compliance PASS and zero open Critical/Important. Fix loops are capped (see `playbooks/pm/orchestration.md`); after the cap the PM escalates instead of looping.

## Part 3 - Receiving a review

Technical evaluation, not social performance.

```
1. READ       all findings before reacting
2. UNDERSTAND restate each in your own words; unclear? ask about ALL unclear items before fixing any
3. VERIFY     check each against the real code and tests
4. EVALUATE   correct for THIS codebase, contract and PRD?
5. RESPOND    fix, or push back with reasoning
6. IMPLEMENT  one item at a time: Critical -> simple fixes -> complex fixes; test after each
```

- **No performative agreement.** No "You're absolutely right!", "Great catch!", "Thanks for...". State the fix: "Fixed: rethrow provider errors as 502 (charge.ts:120), test added."
- **Push back when the finding is wrong**: it breaks existing behavior, the reviewer lacked context, it conflicts with the contract or a logged ruling, or it adds unused "proper" features (grep for actual usage - YAGNI). Push back with code, tests or the spec line, not with tone.
- **Cannot verify?** Say so and say what would settle it.
- **Wrong pushback?** "Checked - you're correct, X does Y. Fixing." Then move on.
- **Conflicts with a user decision or the contract?** Do not silently pick one; raise it to the PM.
- On GitHub, reply in the inline thread, not as a new top-level comment.

## Red flags

| Thought | Reality |
|---|---|
| "CI is green, so it's fine" | Review exists for the bugs CI does not catch: races, authz, migrations, contract drift. |
| "The report says all criteria are met" | Claims. Read the diff. |
| "It's a small diff, skip the review" | Small diffs carry auth bypasses too. Scale lenses down, not to zero. |
| "I'll list everything I noticed" | Noise hides the Critical. Only real, located findings. |
| "This might be a problem somewhere" | No trigger, no Critical. Verify or drop. |
| "I'll fix it while reviewing" | Review is read-only. Fixes go through the fix step with tests. |
| "Reviewer said so, implement it" | Verify first. Reviewers are wrong sometimes. |
| "Push back feels rude" | Silently shipping a wrong fix is worse. Give the reasoning. |
| "Fourth fix round, nearly there" | Hit the cap - escalate to the PM. |

## Outputs

- Review verdict in `.superskill/reports/WO-xxxx.review.md` (orchestrated) or as PR review comments.
- AUTO-FIXED commits, ASK list for the PM, follow-ups for Minor items.

## Related

- `prompts/reviewer.md` - the reviewer subagent template.
- `playbooks/pm/orchestration.md` - review loop, caps, rulings.
- `playbooks/engineering/verification.md` - evidence the reviewer checks.
- `playbooks/backend/security.md`, `playbooks/backend/data.md`, `playbooks/backend/api-design.md` - lens checklists.
- `playbooks/frontend/frontend.md`, `playbooks/frontend/ui-taste/GUIDE.md` - UI lens.
- `templates/pr-body.md` - where the review record goes.

Adapted from obra/superpowers requesting-code-review and receiving-code-review (MIT) and garrytan/gstack review (MIT).
