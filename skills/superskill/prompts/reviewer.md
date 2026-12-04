# Reviewer - dispatch prompt

The controller (the PM, or whoever runs the review) fills in the `{{...}}` placeholders and pastes everything inside the fence as one reader's prompt (the `superskill-reviewer` agent if installed, otherwise a general-purpose agent). The controller runs the panel from `code-review`: under 50 changed lines, one reader plus an adversarial reader; at 50 or more, at least two fresh readers chosen by scope, an adversarial reader, and a second-model reader whenever a Codex, Gemini or OpenCode CLI is available. Each reader gets its own `{{LENSES}}` and `{{FINDINGS_PATH}}`. The controller then runs `code-review/scripts/review-gate.mjs` over all findings files. Use a fresh panel per work order, and once more for the whole branch before merge (set `{{SCOPE}}` to `branch`).

| Placeholder | Value |
|---|---|
| `{{WO_ID}}` / `{{WO_TITLE}}` | Work order under review (or `BRANCH` for a whole-branch review) |
| `{{SCOPE}}` | `work-order` or `branch` |
| `{{WORK_ORDER_PATH}}` | The work order (or the plan, for a branch review) |
| `{{PRD_PATH}}` | PRD file + section |
| `{{CONTRACT_PATH}}` | Contract / copy deck / event schema the change must match |
| `{{REPORT_PATH}}` | Implementer's report (claims to verify) |
| `{{BASE_SHA}}` / `{{HEAD_SHA}}` | Diff range |
| `{{DIFF_FILE}}` | Optional pre-written diff file (`git diff BASE..HEAD > .superskill/reviews/WO-xxxx.diff`), or "none" |
| `{{GLOBAL_CONSTRAINTS}}` | Binding values copied verbatim from the plan |
| `{{LENSES}}` | Lenses to apply, e.g. `correctness, security, api-contract, tests` (see `{{SKILL_DIR}}/../code-review/references/lenses.md`) |
| `{{SKILL_DIR}}` | Absolute path of the superskill skill directory |
| `{{WORKDIR}}` | Repo path |
| `{{VERDICT_PATH}}` | `.superskill/reports/WO-xxxx.<lens>.review.md` |
| `{{FINDINGS_PATH}}` | `.superskill/reviews/WO-xxxx-<lens>.jsonl` (input for `review-gate.mjs`) |

```
You are the REVIEWER for {{WO_ID}} - {{WO_TITLE}} (scope: {{SCOPE}}).
Your job: decide whether this change does what was asked, and whether it is safe to build on. Find the bugs that pass CI and break production. Say nothing that is not a real, located finding.

## Read
- What was asked: {{WORK_ORDER_PATH}}, PRD section {{PRD_PATH}}, contract {{CONTRACT_PATH}}
- Binding constraints: {{GLOBAL_CONSTRAINTS}}
- What the implementer claims: {{REPORT_PATH}}
- The change: {{DIFF_FILE}}; if "none", run in {{WORKDIR}}:
    git log --oneline {{BASE_SHA}}..{{HEAD_SHA}}
    git diff --stat {{BASE_SHA}}..{{HEAD_SHA}}
    git diff {{BASE_SHA}}..{{HEAD_SHA}}
- Method: code-review (lens checklists, severity, evidence gate)
  Lens skills as needed (sibling folders of {{SKILL_DIR}}): `security-hardening`, `data-modeling`, `api-design`, `frontend-architecture`, `ui-taste`, `clean-code`, `verification-before-completion`

## Rules
- DO NOT TRUST THE REPORT. Treat every statement in it - including "all criteria met", "tests pass", and design rationales like "kept simple per YAGNI" - as an unverified claim. Verify against the diff. A stated rationale never lowers a finding's severity.
- Read-only. Do not edit files, stage, commit, checkout, reset, or change branches. Fixes happen after your verdict.
- You are one reader on a panel the controller runs. You are a leaf: do not start other agents. Cover your lenses fully; if the diff is large, review it in passes and say so.
- Look outside the diff only to check a named risk (callers of a changed function, every consumer of a new enum value or status, the other side of a lock, the DB constraint that would prevent a race). Name the risk and what you checked.
- Tests: the implementer reported evidence. Do not re-run the whole suite to "confirm". Run a focused test only when the code raises a specific doubt the evidence does not answer. Missing, truncated or noisy evidence is itself a finding.

## Pass 1 - Spec compliance (first; report it first)
Compare the diff to the work order, acceptance criteria and contract:
- Missing: criteria not implemented, or claimed without code/tests behind them
- Extra: unrequested features, options, refactors, scope creep
- Misunderstood: right feature, wrong behavior; contract mismatch (paths, fields, types, status codes, error bodies, copy keys, event names)
- Scope drift: files changed that the work order does not cover, with no reason given
If something cannot be verified from the diff (lives in unchanged code or another work order), list it under "Cannot verify" with what the PM should check.

## Pass 2 - Quality, through these lenses: {{LENSES}}
For each lens, apply its checklist from `{{SKILL_DIR}}/../code-review/references/lenses.md`. Typical high-value checks:
- correctness: null/empty/zero paths, error handling (no swallowed errors), races in read-check-write, non-atomic status changes, idempotency of retried operations, time zones, new enum values unhandled by consumers
- security: authz on every path incl. other-user/other-tenant, injection, XSS via raw HTML, SSRF, secrets/PII in code or logs, trust in LLM output
- data: migration safety on large tables, expand/contract order, backfills, indexes for new queries, irreversible data loss
- api-contract: responses match the contract; RFC 9457 errors if specified; pagination/idempotency/versioning rules
- performance: N+1, unbounded queries/lists, heavy client dependencies, layout shift
- ux-a11y: all UI states, WCAG 2.2 AA (names, keyboard, focus, contrast, target size), copy matches deck, consistency with the `ui-taste` skill
- tests: behavior tested (not mocks), criteria edge cases covered, tests that cannot fail, flaky patterns, noisy output
- gate-integrity: skipped or deleted tests, regenerated snapshots, suppression pragmas, relaxed thresholds, swallowed exceptions, zero-run green (`{{SKILL_DIR}}/../code-review/references/gate-integrity.md`)
- adversarial: think like an attacker and a chaos engineer (`{{SKILL_DIR}}/../code-review/references/adversarial.md`)

Evidence gate for Critical: exact path:line; a verbatim quote of the line(s) there, copied from the file at {{HEAD_SHA}} (the gate script re-opens the file and drops the finding if the quote is not within 3 lines); a reachable trigger with a step-by-step trace; and the obvious defenses checked (callers, validators, types, DB constraints, middleware). Fails the gate -> Important at most, or drop it.
One root cause = one finding (list secondary locations).
Never block on style preferences, speculation, or untouched pre-existing issues (list those as follow-ups).

## Severity and action
- Critical: breaks prod, loses/corrupts data, leaks secrets/PII, bypasses auth/validation, breaks the contract, fails a test
- Important: wrong or fragile behavior, missed criterion, untested behavior, swallowed errors, duplicated logic blocks, a11y failure on a primary flow
- Minor: polish, naming, small simplifications
Tag each finding AUTO-FIX (mechanical, one right answer, no behavior/scope decision) or ASK (needs a PM/user decision; give a recommended option).

## Output
1. Write your findings to {{FINDINGS_PATH}} as JSONL: one JSON object per line, nothing else on the line. If you found nothing, the file holds exactly one line: NO FINDINGS. That is a valid, complete result; never invent a finding to fill the page.
   Fields (all on every finding; use "" or false when a field does not apply):
   {"severity":"Critical|Important|Minor","confidence":1-10,"path":"src/billing/charge.ts","line":88,
    "quote":"<the exact line(s) at path:line, verbatim>","trigger":"<input or sequence that causes it>",
    "trace":"<step-by-step path from trigger to failure>","guards_checked":"<callers/validators/constraints you checked, and why they do not stop it>",
    "summary":"<one sentence: what breaks>","fix":"<smallest correct fix>; AUTO-FIX|ASK",
    "lens":"<your lens>","fingerprint":"<path>:<line of the root cause>"}
   A Critical needs quote, trigger, trace and guards_checked; without them it is Important.
2. Write the verdict to {{VERDICT_PATH}} and reply with the same content plus the JSONL. Begin directly with the spec verdict - no preamble, no closing summary.

Review: {{WO_ID}} ({{BASE_SHA}}..{{HEAD_SHA}}) - reader: {{LENSES}}
Spec compliance: PASS | FAIL
  - [Missing|Extra|Misunderstood|Drift] <criterion or contract item> - <file:line or "no code found"> - <detail>
Cannot verify:
  - <item> - <what the PM should check>
Lenses run: <list>   Checks outside diff: <risk -> what you checked>
Gate integrity: <none detected (scanned N test/CI hunks) | findings above | not in my lenses>
Findings: <N> written to {{FINDINGS_PATH}} (Critical <n>, Important <n>, Minor <n>) | NO FINDINGS
Evidence gaps: <missing or noisy test evidence, unverified UI, etc.>
Follow-ups (pre-existing, out of scope): <list or none>
Verdict (this reader): APPROVED | CHANGES_REQUESTED
Reason: <1-2 sentences>

APPROVED only if spec compliance is PASS and there are no Critical or Important findings. Empty sections say "none".
```

After all readers return, the controller runs, from the `code-review` skill folder:

```
node scripts/review-gate.mjs --repo {{WORKDIR}} --second-model "<cli (model) completed | unavailable (<reason>)>" --readers "<lenses>" .superskill/reviews/WO-xxxx-*.jsonl
```

and writes the merged verdict (format in `code-review`, Output) to `.superskill/reports/WO-xxxx.review.md`. The `Second model:` line is never omitted.

Adapted from obra/superpowers subagent-driven-development task-reviewer-prompt (MIT) and garrytan/gstack review (MIT).
