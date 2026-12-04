# Verification before completion

**Purpose:** every status claim - "done", "fixed", "passing", "ready to ship" - is backed by evidence produced in this session.
**Owner:** everyone. The PM applies it to agent reports; QA/Review applies it at Gate C.
**Adapted from:** obra/superpowers `verification-before-completion` (MIT) - see `NOTICE.md`.

## When to use

Before any of these: saying work is complete, marking a work order DONE, committing, opening a PR, moving to the next work order, passing a gate, writing release notes, or reporting an agent's result to the user.

## The Iron Law

```
NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE
```

If you did not run the command in this session, after the last change, you cannot claim its result.

## The gate function

```
Before claiming any status:
1. IDENTIFY  which command or check proves the claim
2. RUN       it fully and freshly (not a subset, not a cached result)
3. READ      the whole output: exit code, counts, warnings
4. COMPARE   does the output actually confirm the claim?
     no  -> state the real status, with the evidence
     yes -> state the claim, with the evidence
5. ONLY THEN make the claim
```

## Claim -> required evidence

| Claim | Required evidence | Not enough |
|---|---|---|
| Tests pass | Full suite run: N passed, 0 failed, exit 0 | An earlier run; "should pass"; one file |
| Types / lint clean | Typecheck and linter output with 0 errors | One of them; editor squiggles gone |
| Build works | Build command exit 0 (production mode) | Dev server runs |
| Bug fixed | Regression test red->green, plus original symptom re-checked | Code changed, assumed fixed |
| UI works | Browser check with screenshot/console log ([qa.md](qa.md)) | Component test only |
| Accessible | Axe (or equivalent) run + keyboard pass on the changed screens | "Used shadcn, so it's accessible" |
| API matches contract | Contract tests / schema validation against the frozen spec | Handler returns 200 |
| Migration safe | Applied and rolled back on a copy; expand/contract steps listed | "It's additive" |
| Performance OK | Measured numbers vs budget (Lighthouse/CWV, p95 latency) | "Feels fast" |
| Security reviewed | Checklist in [../backend/security.md](../backend/security.md) walked, scanners run | "No obvious issues" |
| Work order done | Each acceptance criterion ticked with its evidence | Tests green |
| Agent finished | Diff inspected (`git diff`), checks re-run by you | The agent's report |
| Copy/marketing ready | Copy deck keys all filled, claims sourced, links resolve | "Draft looks good" |

## Release readiness (Gate C) evidence pack

For M/L work, the PM collects into the PR body (`../../templates/pr-body.md`, check record section):

- [ ] Full test suite, typecheck, lint, build - commands + results
- [ ] Every work order DONE with reviewer verdict "approved"
- [ ] Review panel findings resolved or explicitly accepted ([code-review.md](code-review.md))
- [ ] Browser QA report with screenshots for changed journeys ([qa.md](qa.md))
- [ ] Accessibility (WCAG 2.2 AA spot checks) and Core Web Vitals on key pages
- [ ] Security checklist + dependency audit output
- [ ] Migrations rehearsed; rollback plan written
- [ ] Docs/changelog/release notes updated
- [ ] Analytics events firing (if the PRD defines metrics)

## Reporting format

```text
Status: DONE
Evidence:
  $ npm test          -> 214 passed, 0 failed (exit 0)
  $ npm run typecheck -> 0 errors
  $ npm run build     -> exit 0
Acceptance:
  [x] AC1 Given ... -> tests/orders.test.ts "creates order" 
  [x] AC2 ...      -> screenshot .superskill/reports/WO-0007/checkout.png
Not verified: email delivery (no SMTP in sandbox) - flagged as concern
```

Say what you did **not** verify. An honest gap is a concern; a hidden gap is a false report.

## Red flags - stop and run the check

| Thought / wording | Reality |
|---|---|
| "Should work now", "probably", "seems to" | Run it. |
| "Great, done!" before any command output | Satisfaction is not evidence. |
| "The linter passed so it builds" | Linters don't compile. |
| "The agent said success" | Reports are claims. Check the diff and re-run. |
| "I ran it before my last edit" | Stale. Run it again. |
| "Partial run is representative" | Partial proves partial. |
| "I'm confident" | Confidence is not evidence. |
| "Just this once" | No exceptions. |

## Outputs

- Evidence block in every report (`../../templates/report.md`)
- Check record in every PR body
- Gate C decision recorded in the ledger by the PM ([../pm/orchestration.md](../pm/orchestration.md))

## Links

[tdd.md](tdd.md) | [code-review.md](code-review.md) | [qa.md](qa.md) | [../pm/delivery.md](../pm/delivery.md)
