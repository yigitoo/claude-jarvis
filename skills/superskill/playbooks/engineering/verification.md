# Verification Before Completion

## Purpose / When to use

Evidence before claims, always. A status word ("done", "fixed", "passing", "ready", "shipped") is a claim about the world; the only thing that backs it is output you produced in this session, after the last change.

Use before:

- Any status or success statement - including paraphrases ("looks good", "should work now", "all set").
- Every commit, push, PR, merge, deploy or release.
- Marking a work order DONE, moving to the next work order, or reporting to the PM/user.
- Accepting a subagent's report as true.

Gate C (release readiness, `playbooks/pm/delivery.md`) is this playbook applied to the whole release.

## Iron Law

```
NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE
```

If you did not run the command after your last edit, you cannot claim what it would say.

## The gate function

```
BEFORE claiming any status:
1. IDENTIFY  - which command or check proves this exact claim?
2. RUN       - the full command, fresh, after the last change (not a subset, not a cached run)
3. READ      - all of the output: exit code, failure count, warnings, skipped tests
4. COMPARE   - does the output actually prove the claim?
                no  -> state the real status, with the output
                yes -> state the claim, with the output
5. ONLY THEN - say it
```

Skipping a step is not a shortcut; it is reporting something you do not know.

## Claim -> required evidence

| Claim | Required evidence | Not sufficient |
|---|---|---|
| Tests pass | Full test command output with 0 failures, 0 errors, and the count | An earlier run; one file passing; "should pass" |
| Bug fixed | Original reproduction now passes; regression test RED before / GREEN after | "Code changed", "makes sense now" |
| Build succeeds | Build command exit 0 | Lint passing; dev server running |
| Types / lint clean | Type checker and linter output: 0 errors | IDE shows no squiggles |
| Migration safe | Migration applied (and rolled back, if supported) on a copy with realistic data; app tests pass against it | "It's additive" |
| API matches contract | Contract tests or schema validation of real responses against `docs/superskill/contracts/*.yaml` | Handler code "looks right" |
| UI works | Real browser run of the flow (`playbooks/engineering/qa.md`): screenshots of each state, console free of errors | Component renders in a unit test only |
| Accessible (WCAG 2.2 AA) | Automated scan (e.g. axe) with 0 violations on changed pages + manual keyboard pass (tab order, visible focus, no traps) + labels/names checked + contrast checked | "Uses semantic HTML" |
| Responsive | Screenshots at mobile, tablet, desktop widths | One desktop screenshot |
| Performant | Measured numbers against the budget: Core Web Vitals (LCP, INP, CLS) or lab equivalents for pages; p95 latency / query plans for endpoints; bundle size diff | "It felt fast" |
| Secure | Authz tests for each role incl. the "other tenant/user" case; input validation tests; dependency audit (`npm audit`, `pip-audit`, `osv-scanner` or the stack's equivalent); secret scan of the diff; checklist from `playbooks/backend/security.md` | "No obvious issues" |
| Copy correct | Rendered text matches the approved copy deck key by key; spell check run; every link opened and returns 200; no placeholder / lorem text | Copy file updated |
| Analytics live | Event observed in the analytics debugger / network tab with the agreed name and properties | Tracking call added |
| SEO ready | Rendered page source shows title, description, canonical, OG tags; sitemap/robots fetched; structured data validated | Meta tags in a component |
| Requirements met | Acceptance criteria re-read and checked one by one, each with its evidence | "Tests pass" |
| Subagent's work done | Diff inspected (`git diff BASE..HEAD`), key checks re-run, criteria checked | The agent's report says DONE |
| Deployed | Health check / smoke test against the deployed URL, version or commit shown by the running service | Deploy command exited 0 |

## Evidence format

Paste the command and the decisive lines, not a paraphrase:

```
$ npm test
...
Test Files  42 passed (42)
     Tests  318 passed (318)
exit 0
```

For UI evidence: the screenshot paths or the browser tool's output, the URL, and the viewport. For numbers: the value, the budget, and how it was measured (lab vs field, device profile).

If the evidence is bad, say so plainly: "Build fails: 2 type errors in `src/api/client.ts` (output below). Not done."

## Verifying delegated work (PM / reviewer)

1. Read the report - as claims.
2. Look at the diff yourself. Does it contain what the report says? Anything extra?
3. Re-run the decisive check (tests, build) on the integrated branch - a green run proves only the tree it ran on.
4. Walk the acceptance criteria against the diff and evidence.
5. Only then mark the work order DONE on the board.

## Wording rules

- No "should", "probably", "seems to", "I believe" next to a status.
- No celebration before evidence ("Great!", "Perfect!", "Done!").
- Partial is fine if labeled: "Unit and integration tests pass (output below). E2E not run - Playwright browsers not installed. Status: DONE_WITH_CONCERNS."
- Report what you did not verify. Silence about a gap reads as a claim that it was checked.

## Checklist

- [ ] Each claim in my message has evidence produced after my last edit.
- [ ] I ran the full suite, not just my file.
- [ ] I read the whole output, including warnings and skips.
- [ ] Acceptance criteria checked one by one.
- [ ] Discipline-specific evidence included (a11y/perf/security/copy where relevant).
- [ ] Unverified items are named, with the reason.

## Red flags

| Thought | Reality |
|---|---|
| "Should work now" | Run it. |
| "I'm confident" | Confidence is not evidence. |
| "It passed a few minutes ago" | You changed something since. Rerun. |
| "Linter passed, so it builds" | Linters do not compile. |
| "The agent said it succeeded" | Reports are claims. Check the diff and rerun. |
| "Just this once" | That is the one that ships broken. |
| "Partial check is enough" | A partial check proves the part you checked. Say which part. |
| "Accessibility is fine, it's a standard component" | Composition breaks a11y. Scan and tab through it. |
| "Too tired to rerun everything" | Then report it as not verified. |
| "Different wording, so the rule doesn't apply" | Any implication of success counts. |

## Outputs

- Evidence blocks in reports (`templates/report.md`), PR bodies (`templates/pr-body.md` check record) and release readiness notes.
- Honest status: DONE only with evidence; otherwise DONE_WITH_CONCERNS, BLOCKED or NEEDS_CONTEXT.

## Related

- `playbooks/engineering/tdd.md` - RED/GREEN evidence.
- `playbooks/engineering/qa.md` - browser evidence.
- `playbooks/engineering/code-review.md` - review verdicts.
- `playbooks/pm/delivery.md` - Gate C release readiness.
- `playbooks/frontend/frontend.md` - performance budgets and a11y targets.
- `playbooks/backend/security.md` - security checklist.

Adapted from obra/superpowers verification-before-completion (MIT).
