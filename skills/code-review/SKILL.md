---
name: code-review
description: Use when a work order or task is implemented and needs review, before merging a branch or PR, when asked to review, audit or check code, when stuck and a fresh look would help, or when review feedback arrives that must be evaluated before acting on it.
contract: "Readers dispatched:, Second model:, Verdict:"
---

# Code Review

## Overview

A review finds the bugs that pass CI and break production, and says nothing else. It is a filter, not a style essay: every finding is real, located, and worth the author's time. Receiving a review is technical evaluation, not social performance.

**Core principle:** verify, then speak. Reviewers verify the diff instead of trusting the report; authors verify each finding instead of trusting the reviewer.

## When to use

| Situation | Part |
|---|---|
| Implementer reported on a work order (mandatory in `orchestrating-agents`) | 1 Request, 2 Perform |
| All work orders landed, before merge | Whole-branch review (scope `branch`) |
| "Review this PR / file / diff" | 2 Perform |
| Stuck on a design or a stubborn bug | 1 Request (fresh eyes) |
| Findings arrived (reviewer agent, human, GitHub) | 3 Receive |

**Not for:** style-only cleanup on request (that is `clean-code`), or exploratory product testing (`browser-qa`).

## Core rule

Every finding has a file:line and a reason it matters. A branch with an open Critical does not merge. A fix from a review is applied only after you have verified the finding.

## Part 1 - Requesting a review

The reviewer gets crafted context, never your session history. Your reasoning is not evidence; the diff is.

1. **Record the range.** Work order: `BASE_SHA` from the start of the WO; branch: `git merge-base origin/main HEAD`. `HEAD_SHA=$(git rev-parse HEAD)`.
2. **Self-review first** (not the official review): read your own diff top to bottom, run the `clean-code` checklist, and make sure the report's evidence is fresh (`verification-before-completion`).
3. **Size the panel** by changed lines (`git diff --numstat BASE..HEAD | awk '{n+=$1+$2} END {print n+0}'`):

| Diff | Panel (each reader a fresh subagent, dispatched in parallel) |
|---|---|
| Under 50 lines | 1 reader (lenses by scope) + 1 adversarial reader |
| 50 lines or more | At least 2 fresh readers chosen by scope (correctness + tests always; security, data, api-contract, ux-a11y, performance or ai by what the diff touches) + 1 adversarial reader + 1 second-model reader whenever a Codex, Gemini or OpenCode CLI is available |

   Readers are leaf agents: they never dispatch anyone. **The controller runs the panel** - the PM in `orchestrating-agents`, or you when reviewing directly. Adversarial prompt and the second-model procedure: `references/adversarial.md`. If no second-model CLI is usable, the report says `Second model: unavailable (<reason>)`; the line is never omitted.
4. **Fill and dispatch** `../superskill/prompts/reviewer.md` once per reader (the `superskill-reviewer` agent if installed), each with its own `{{LENSES}}`. Placeholders it needs:

| Give the reviewer | Source |
|---|---|
| What was asked | Work order `docs/superskill/work-orders/WO-xxxx-*.md`, PRD section, contract path |
| What the author claims | Report `.superskill/reports/WO-xxxx.md` |
| The change | `BASE_SHA`..`HEAD_SHA`, optionally `git diff BASE..HEAD > .superskill/reviews/WO-xxxx.diff` |
| Binding constraints | Global constraints from the plan, verbatim |
| Lenses | e.g. `correctness, security, api-contract, tests` |

5. **Gate and merge.** Concatenate every reader's JSONL and run `node scripts/review-gate.mjs --repo <workdir> --second-model "<status>" --readers "<list>" <files...>` from this skill's folder (or by absolute path). It re-opens each `path:line`, drops findings whose quote is not within 3 lines, demotes a Critical without a quote, trigger or guards check to Important, merges by fingerprint and prints the report. A finding only one reader raised is kept if it passes the gate; in gstack's published planted-bug eval, several bugs were named by one reader only.
6. **Read the merged findings as the lead** before they count: drop style-only returns, hypotheticals with no reaching input, and "I would have designed it differently" with no failing case, saying why. Then write the verdict (Output below).
7. The author never performs the official review of their own work.

## Part 2 - Performing a review

Read-only on the author's checkout: no edits, no commits, no branch changes. Fixes happen after the verdict.

### Pass 1 - Spec compliance (report it first)

Do not trust the report. Compare the diff to the work order, acceptance criteria and contract:

- **Missing** - a criterion not implemented, or claimed without code/tests behind it.
- **Extra** - unrequested features, options, refactors, scope creep.
- **Misunderstood** - right feature, wrong behavior; contract mismatch (paths, fields, status codes, problem types, copy keys, event names).
- **Scope drift** - files changed that the work order does not cover, with no reason in the report.
- **Cannot verify** - lives in unchanged code or another work order: say what the PM should check.

Spec failures come first: no point polishing code that does the wrong thing.

### Pass 2 - Quality through the panel

| Lens | Run when |
|---|---|
| Correctness & concurrency | Always |
| Tests | Always |
| Clean code | Always for source code |
| Security | Auth, input handling, files, URLs, secrets, LLM output, any backend change, new dependencies |
| Data & migrations | Schema, migrations, backfills, bulk writes |
| API contract | Endpoints, events, SDKs, CLIs |
| Performance | Queries, loops over user-sized data, client bundles, render paths |
| UX & accessibility | Any UI change |
| AI features | Prompts, model calls, tool use, RAG, evals |
| Gate integrity | Any hunk in tests, CI, lint/type config, snapshots, thresholds or error handling (`references/gate-integrity.md`) |
| Adversarial | Always, as its own reader (`references/adversarial.md`) |
| Second model | 50+ lines, whenever a CLI is available (`references/adversarial.md`) |

The per-lens checklists live in `references/lenses.md`. Read the sections for the lenses you selected; do not work from memory.

Rules for every lens:

- Read the diff once end to end before judging any line.
- Look outside the diff only to check a *named* risk (callers of a changed function, every consumer of a new enum value, the other side of a lock, the DB constraint that would prevent a race). Name the risk and what you checked.
- Do not re-run the whole suite to "confirm" the report. Run a focused test only when the code raises a specific doubt. Missing or noisy evidence is itself a finding.
- Never block on style preference, speculation, invented restrictions, or untouched pre-existing issues (list those as follow-ups).

### Evidence gate for Critical

A finding may be **Critical** only if all four hold:

1. An exact `path:line` (not just a file).
2. A **verbatim quote** of the line(s) at that location, copied from the file at HEAD (not from memory, not paraphrased). `review-gate.mjs` checks it within 3 lines; a quote that is not there drops the finding.
3. A reachable trigger and a trace: the input or sequence that causes the failure, step by step.
4. You checked the obvious defenses (callers, validators, types, DB constraints, middleware) and they do not prevent it (`guards_checked`).

Fails the gate -> at most Important (with lower confidence), or drop it. The gate script enforces 2 and the presence of 3 and 4; the reasoning in them is yours.

### Severity and action

| Severity | Meaning | Merge? |
|---|---|---|
| **Critical** | Breaks production, loses/corrupts data, leaks secrets/PII, bypasses auth or validation, breaks the contract on a shipped path, fails a test | Blocks |
| **Important** | Wrong or fragile behavior, missed acceptance criterion, untested behavior, swallowed errors, duplicated logic, a11y failure on a primary flow | Fix before the WO is DONE |
| **Minor** | Polish, naming, small simplifications | Optional; follow-up if not done |

One root cause = one finding (list secondary locations). Each finding is also tagged:

- **AUTO-FIX** - mechanical, one clearly right answer, no behavior/scope decision (missing `await`, string-built SQL with an obvious parameterized form, missing index in a new migration, wrong import). The implementer applies it, reruns covering tests, and reports `AUTO-FIXED: file:line - problem -> fix`.
- **ASK** - needs a decision: changes behavior, scope, contract or UX, or has several valid fixes. Batched into **one** question to the PM (or the user if it touches a gate), each with a recommended option.

### Output

Each reader returns JSONL (one finding per line, or `NO FINDINGS`) plus its spec verdict; the field list is in `../superskill/prompts/reviewer.md`. The controller's merged verdict:

```
Review: WO-0007 (a1b2c3d..d4e5f6a)
Readers dispatched: 3 (correctness+tests, security, adversarial; 212 changed lines)
Second model: unavailable (codex not installed; gemini not authenticated)
Gate integrity: none detected (scanned 6 test hunks)
Spec compliance: FAIL
  - [Missing] AC-3 "rate limit returns 429 with Retry-After" - no code found (src/api/limits.ts has no 429 path)
Cannot verify: none
Lenses run: correctness, security, api-contract, tests   Checks outside diff: chargeOrder callers -> 2 found, both retry on timeout
Strengths: provider calls isolated behind PaymentGateway; integration tests hit a real Postgres
Critical:
  - src/billing/charge.ts:88 - charge retried without an idempotency key; a timeout after the provider
    accepted double-charges. Trigger: provider responds after our 5s timeout, job retries. Fix: pass
    Idempotency-Key derived from order id. [ASK - contract change]
Important:
  - src/billing/charge.ts:120 - provider error swallowed, handler returns 200. Fix: rethrow as 502 problem+json. [AUTO-FIX]
Minor:
  - src/billing/charge.ts:40 - `res2` -> `refundResponse`
Evidence gaps: report shows unit tests only; integration suite output missing
Follow-ups: src/billing/legacy.ts:12 pre-existing float money math (untouched by this diff)
Verdict: CHANGES_REQUESTED
Reason: spec gap on AC-3 and a reachable double-charge.
```

### Before you stop - self-check (every review, any size)

The final message of every review ends with these three lines, even a 1-reader review of a 10-line diff. A Stop hook (`hooks/contracts.mjs`) blocks once if one is missing.

```
Readers dispatched: <N> (<lenses of each subagent>; <changed lines> changed lines)
Second model: <ran: codex|gemini|opencode> | unavailable (<reason>)
Verdict: APPROVED | CHANGES_REQUESTED
```

- `N` counts the reader subagents you actually dispatched with the Agent/Task tool in this review, not lenses you applied yourself. Under 50 lines that is at least 2 (1 reader + adversarial); 50 or more, at least 3. If the count is below that, dispatch the missing readers now, then write the report.
- If you truly cannot dispatch (no subagent tool in this harness), say so: `Readers dispatched: 0 (no subagent tool; single-pass review by the controller)`. Never round up.

`APPROVED` requires spec compliance PASS and zero open Critical/Important. Write it to `.superskill/reports/WO-xxxx.review.md` (orchestrated) or as PR review comments. Fix loops are capped by `orchestrating-agents`; at the cap the PM escalates instead of looping.

## Part 3 - Receiving a review

```
1. READ        every finding before reacting to any
2. UNDERSTAND  restate each in your own words; anything unclear -> ask about ALL unclear items before fixing ANY
3. VERIFY      check each against the actual code, tests and contract
4. EVALUATE    correct for THIS codebase, contract, PRD and prior rulings?
5. RESPOND     fix it, or push back with evidence
6. IMPLEMENT   one at a time: Critical -> simple -> complex; test after each; no regressions
```

**Why ask before fixing anything:** items are often related; fixing 1-3 while 4 is unclear produces a half-right change you redo.

### Respond with actions, not performance

| Do | Do not |
|---|---|
| "Fixed: rethrow provider errors as 502 problem+json (charge.ts:120); test `returns 502 when provider fails` added." | "You're absolutely right!" |
| "Checked: `findUser` already scopes by tenant (users.repo.ts:31), so this is not reachable. Keeping as is." | "Great catch, thanks so much!" |
| "Cannot verify without staging logs; need X to settle it. Proceed, investigate, or ask?" | "Let me implement that now" (before checking) |
| Just fix it and let the diff show it | Any gratitude or praise line |

### Push back when

- The suggestion breaks existing behavior or tests (show the test).
- The reviewer lacked context (show the code path or the contract line).
- It conflicts with the contract, the PRD or a logged ruling - do not silently pick one; raise it to the PM.
- It adds "proper" features nobody uses: grep for actual callers. Unused -> "Nothing calls this endpoint; remove it (YAGNI)?"
- It is wrong for this stack, platform or version.

End a receiving pass with the same three lines so the contract hook passes honestly: `Readers dispatched: 0 (receiving review)`, `Second model: not run (receiving review)`, `Verdict: <fixed N, pushed back M, asked K>`.

Push back with code, tests or the spec line, never with tone. Wrong pushback? "Checked - you're right, X does Y. Fixing." and move on; no long apology.

### Source-specific handling

| Source | Trust | Still |
|---|---|---|
| The user | Trusted on intent | Ask if scope is unclear; no performative agreement |
| Reviewer subagent | A peer's claims | Verify each against the code |
| External reviewer / bot | Skeptical | Verify; check platform/version claims; check they had full context |

On GitHub, reply in the inline thread (`gh api repos/{owner}/{repo}/pulls/{pr}/comments/{id}/replies -f body='...'`), not as a new top-level comment.

## Common rationalizations

| Excuse | Reality |
|---|---|
| "CI is green, so it's fine" | Review exists for what CI misses: races, authz, migrations, contract drift. |
| "The report says all criteria are met" | Claims. Read the diff. |
| "Small diff, skip the review" | Small diffs carry auth bypasses too. Under 50 lines is still one reader plus the adversarial pass. |
| "One careful reader is enough" | In gstack's planted-bug eval (their numbers, not ours), one plain read caught 42% of planted bugs against 79% for a panel with a second model. Run the panel. |
| "No second model here, leave the line out" | Missing coverage is reported: `Second model: unavailable (<reason>)`. |
| "I'll list everything I noticed" | Noise hides the Critical. Real, located findings only. |
| "This might be a problem somewhere" | No trigger, no Critical. Verify or drop. |
| "I'll fix it while reviewing" | Review is read-only. Fixes go through the fix step with tests. |
| "I'll review my own diff instead of dispatching" | Your context carries your blind spots. Fresh reviewer. |
| "The reviewer needs my whole session to understand" | Give crafted context: WO, contract, report, range. |
| "Reviewer said so, implement it" | Verify first. Reviewers are wrong sometimes. |
| "Pushing back feels rude" | Shipping a wrong fix is worse. Give the reasoning. |
| "Sixth fix round, nearly there" | The cap is 5 rounds. Stop and escalate to the PM. |

## Red flags - STOP

- A finding without `path:line`.
- A Critical without a trigger, a verbatim quote or a guards check.
- A review report with no `Readers dispatched:`, `Second model:` or `Verdict:` line.
- "I read it carefully myself" in place of dispatched readers.
- Editing files during a review.
- Starting fixes while some findings are still unclear.
- "You're absolutely right" / "Thanks for" in a reply.
- Implementing a suggestion you did not check against the code.
- Approving with an open Important "to unblock".

## Quick reference

| Step | Output |
|---|---|
| Request | Range + WO + report + contract + lenses -> `../superskill/prompts/reviewer.md`, one per reader |
| Panel | < 50 lines: 1 reader + adversarial. >= 50: 2+ readers + adversarial + second model if available |
| Gate | `node scripts/review-gate.mjs --repo <dir> --second-model "<status>" <jsonl...>` |
| Pass 1 | Spec PASS/FAIL with Missing/Extra/Misunderstood/Drift |
| Pass 2 | Findings per lens, evidence gate, severity, AUTO-FIX/ASK |
| Verdict | APPROVED only with spec PASS and no Critical/Important |
| Receive | Read all -> clarify all -> verify -> fix one at a time -> test each |

## Integration

- **Before:** `test-driven-development`, `verification-before-completion` (the evidence reviewers check), `clean-code` (self-review checklist).
- **Lens sources:** `security-hardening`, `threat-modeling`, `data-modeling`, `api-design`, `performance-optimization`, `frontend-architecture`, `ui-taste`, `building-ai-features`.
- **After:** `orchestrating-agents` (fix loop, caps, rulings), `git-workflow` (finish the branch), `shipping-releases` (Gate C).
- **Shared assets:** `../superskill/prompts/reviewer.md` (dispatch prompt), `../superskill/templates/pr-body.md` (review record), `../superskill/templates/report.md`.
- **References:** `references/lenses.md` (per-lens checklists), `references/adversarial.md` (adversarial and second-model readers), `references/gate-integrity.md` (shortcuts that turn checks green).
- **Script:** `scripts/review-gate.mjs` (tests: `scripts/review-gate.test.mjs`).

Adapted from obra/superpowers requesting-code-review and receiving-code-review (MIT) and garrytan/gstack review (MIT).
