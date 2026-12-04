---
name: verification-before-completion
description: Use when about to claim work is done, fixed, passing or ready, in any language (done, bitti, tamam, listo, fertig, fini); before any commit, push, PR, merge, deploy or release, including "it is done, commit it"; before marking a work order DONE; and when accepting a subagent success report.
---

# Verification Before Completion

## Overview

Evidence before claims, always. A status word ("done", "fixed", "passing", "ready", "shipped") is a claim about the world; the only thing that backs it is output you produced in this session, after your last change.

**Core principle:** if you did not run it after the last edit, you do not know what it says.

**Violating the letter of this rule is violating the spirit of this rule.** Paraphrases count: "should be good now", "all set", "that ought to do it" are claims.

## When to use

Before:

- Any status or success statement, in any wording, including expressions of satisfaction ("Great, that works!").
- Every commit, push, PR, merge, deploy, release, tag.
- Marking a work order DONE on the board, moving to the next task, writing a report.
- Accepting a subagent's or another person's report as true.
- Answering "is it working?" from the user.

Gate C (release readiness, `shipping-releases`) is this skill applied to a whole release.

**Not a substitute for** `test-driven-development` (which produces evidence as you go) or `code-review` (which judges quality). This skill decides what you may *say*.

## The Iron Law

```
NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE
```

## The gate function

Run this every time, before the words leave you:

```
1. IDENTIFY  which command or check proves this exact claim?
2. RUN       the full command, fresh, after the last change - not a subset, not a cached result
3. READ      all of the output: exit code, counts, failures, errors, warnings, skips
4. COMPARE   does the output actually prove the claim?
               no  -> state the real status, with the output
               yes -> state the claim, with the output
5. ONLY THEN say it
```

Skipping a step is not a shortcut. It is reporting something you do not know.

## Claim -> required evidence

| Claim | Required evidence | Not sufficient |
|---|---|---|
| Tests pass | Full test command, 0 failures, 0 errors, the count shown | An earlier run; one file passing; "should pass" |
| Bug fixed | Original reproduction passes; regression test RED before / GREEN after (revert check) | "Code changed", "makes sense now" |
| Build succeeds | Build command exit 0 | Lint passing; dev server running; editor shows no errors |
| Types / lint clean | Type checker and linter output with 0 errors | No red squiggles |
| Migration safe | Applied (and rolled back if supported) on a copy with realistic data; app tests pass against it (`data-modeling`) | "It's additive" |
| API matches contract | Contract tests or schema validation of real responses against `docs/superskill/contracts/*.yaml` (`api-design`) | Handler "looks right" |
| UI works | Real browser run of the flow: screenshot per state, console free of errors (`browser-qa`) | Component unit test only |
| Accessible (WCAG 2.2 AA) | axe (or equivalent) 0 violations on changed pages + keyboard pass (order, visible focus, no traps) + names/labels + contrast | "Uses semantic HTML" |
| Responsive | Screenshots at ~375, ~768, ~1280+ px | One desktop screenshot |
| Performant | Numbers vs the budget, with method: CWV or lab equivalents for pages; p95 latency / query plan for endpoints; bundle diff (`performance-optimization`) | "Feels fast" |
| Secure | Authz tests per role incl. other-user/other-tenant; input validation tests; dependency audit (`npm audit`, `pip-audit`, `osv-scanner`); secret scan of the diff (`security-hardening`) | "No obvious issues" |
| Copy correct | Rendered text matches the approved copy deck key by key; links return 200; no placeholder text (`copywriting`) | Copy file updated |
| Analytics live | Event observed in the network tab / analytics debugger with the agreed name and properties (`product-metrics`) | Tracking call added |
| SEO ready | Rendered HTML shows title, description, canonical, OG tags; sitemap/robots fetched; structured data validated (`seo`) | Meta component added |
| Requirements met | Acceptance criteria re-read, checked one by one, each with its proof | "Tests pass" |
| Subagent's work done | Diff inspected, decisive checks re-run on the integrated tree, criteria walked | The agent's report says DONE |
| Deployed | Health check / smoke test against the deployed URL; running version or commit shown | Deploy command exited 0 |
| Model / experiment result | Metric with seed(s), split, N runs, and the command that produced it (`ml-research`) | One lucky run |
| Proof / derivation correct | Each step checked; numeric spot-check or a CAS/solver where possible (`math-reasoning`) | "The algebra works out" |

## Evidence format

Paste the command and the decisive lines, not a paraphrase:

```
$ npm test
 Test Files  42 passed (42)
      Tests  318 passed (318)
   Duration  9.84s
$ echo $?
0
```

- UI evidence: screenshot paths, URL, viewport, browser.
- Numbers: value, budget, how measured (lab vs field, device profile, N runs, median/p95).
- If the evidence is bad, say so plainly: "Build fails: 2 type errors in `src/api/client.ts` (output below). Not done."

## Worked example

**Bad:**

> Fixed the date bug - the invoice test should pass now. Ready for review!

No command, "should", celebration, and nothing says whether the rest of the suite still passes.

**Good:**

> Root cause: month boundaries were built in local time (debug log in the report).
> ```
> $ TZ=UTC npx vitest run test/billing
>  Tests  27 passed (27)
> $ TZ=America/New_York npx vitest run test/billing
>  Tests  27 passed (27)
> $ npx vitest run
>  Test Files  42 passed (42)   Tests  319 passed (319)
> $ npx tsc --noEmit && echo ok
> ok
> ```
> Regression check: with the fix reverted, `includes an invoice at 23:30 on the last day...` fails (`expected 3, received 2`); restored, it passes.
> Not verified: the staging cron run (needs a deploy). Status: DONE_WITH_CONCERNS.

## Verifying delegated work (PM, reviewer, lead agent)

A report is a set of claims.

1. Read the report as claims, not facts.
2. Inspect the diff yourself (`git diff BASE..HEAD --stat`, then the files that matter). Does it contain what the report says? Anything extra or missing?
3. Re-run the decisive checks (tests, build, type check) **on the integrated tree** - a green run proves only the tree it ran on.
4. Walk the acceptance criteria against diff and evidence, one by one.
5. Only then set `status: done` in the work order's frontmatter (check the board with `node ../superskill/scripts/board.mjs`) and log it in `.superskill/ledger.md`.

## Wording rules

- No "should", "probably", "seems to", "I believe", "looks like" next to a status.
- No celebration before evidence ("Great!", "Perfect!", "Done!", "All good!").
- Partial is fine when labeled: "Unit and integration tests pass (output below). E2E not run - Playwright browsers not installed. Status: DONE_WITH_CONCERNS."
- Name what you did not verify, with the reason. Silence about a gap reads as a claim that it was checked.
- Use the report statuses exactly: `DONE`, `DONE_WITH_CONCERNS`, `BLOCKED`, `NEEDS_CONTEXT` (`../superskill/templates/report.md`).

## When you cannot run the check

Sometimes the decisive check is not available here: no browser, no staging access, no credentials, a 2-hour suite, hardware you do not have.

1. Run everything you *can* (unit, build, types, a focused subset) and paste it.
2. Name the check you could not run, why, and who or what can run it ("E2E needs Playwright browsers; `npx playwright install chromium` was blocked by the network policy").
3. Downgrade the status: `DONE_WITH_CONCERNS` (gap is minor and named) or `BLOCKED` (the gap is the acceptance criterion).
4. Never substitute reasoning for the missing output ("the CSS is correct, so it renders fine").

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Should work now" | Run it. |
| "I'm confident" | Confidence is not evidence. |
| "It passed a few minutes ago" | You changed something since. Rerun. |
| "Linter passed, so it builds" | Linters do not compile. |
| "The agent said it succeeded" | Reports are claims. Check the diff, rerun. |
| "Only my file changed, so only my tests matter" | Imports, shared fixtures and types reach further than you think. Full suite. |
| "Just this once" | That is the one that ships broken. |
| "Partial check is enough" | A partial check proves the part you checked. Say which part. |
| "It's a standard component, accessibility is fine" | Composition breaks a11y. Scan and tab through it. |
| "Too tired to rerun everything" | Then report it as not verified. |
| "Different wording, so the rule doesn't apply" | Any implication of success counts. |
| "The user is waiting, I'll verify after I reply" | A fast wrong answer costs more than a slow right one. |

## Red flags - STOP

- About to type "done", "fixed", "works", "passing", "ready" - and the last command you ran was before your last edit.
- About to commit, push or open a PR without having run the suite on this tree.
- "Should", "probably", "seems to" in a status sentence.
- Celebrating before the output is on screen.
- Trusting a subagent's DONE without looking at the diff.
- Summarizing output you did not read to the end (warnings, skipped tests).

## Checklist (create a todo per item before any completion claim)

- [ ] Each claim in my message has evidence produced after my last edit.
- [ ] I ran the full suite / build / type check, not just my file.
- [ ] I read the whole output, including warnings and skips.
- [ ] Acceptance criteria checked one by one, each with proof.
- [ ] Discipline-specific evidence included where relevant (a11y, perf, security, copy, analytics).
- [ ] Unverified items are named, with the reason.
- [ ] Status word matches the evidence (DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT).

## Quick reference

| About to... | First run |
|---|---|
| Say "tests pass" | Full test command; read the counts |
| Say "fixed" | Original repro + regression test with revert check |
| Commit | `git diff --staged` + tests on this tree |
| Open a PR | Full suite, build, lint/types; paste into the PR check record (`../superskill/templates/pr-body.md`) |
| Merge | Tests on the merged result |
| Mark a WO DONE | Diff review + decisive checks + criteria walk |
| Say "deployed" | Smoke test against the deployed URL; version endpoint |

## Integration

- **Fed by:** `test-driven-development` (RED/GREEN evidence), `systematic-debugging` (regression proof), `browser-qa` (UI evidence), `performance-optimization` (numbers).
- **Feeds:** `code-review` (reviewers check this evidence), `git-workflow` (finish a branch only on green), `shipping-releases` (Gate C), `orchestrating-agents` (PM accepts work orders).
- **Shared assets:** `../superskill/templates/report.md`, `../superskill/templates/pr-body.md`, `../superskill/scripts/board.mjs`.

Adapted from obra/superpowers verification-before-completion (MIT).
