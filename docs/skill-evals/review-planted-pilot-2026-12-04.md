# Planted-bug review eval: pilot (2026-12-04), not a result

We learned that the harness works end to end, and that one of our own synthetic plants was not a bug: both arms correctly said the code was safe, so we replaced the case before any counted trial. We also learned that on these small PRs the plain prompt (A0) caught everything the `code-review` skill (A1) caught, at about a third of the cost. You should not read that as "the skill does not help". This is 4 case runs on 3 cases, 1 trial each, on Sonnet rather than the preregistered Opus. It is a pilot by the [prereg](../../evals/review-planted/prereg.md)'s own rules, and no decision is taken from it.

## What ran

- Prereg: [evals/review-planted/prereg.md](../../evals/review-planted/prereg.md), frozen 2026-12-04 before this pilot, with one dated amendment after it (below).
- Pilot 1: the first 3 cases in the seeded run order (`s09-static-prefix-escape`, `r07-app-remember-button-high-risk`, `r05-server-bind-order`), 1 trial per arm.
- Pilot 2: the amended `s09` case alone, 1 trial per arm.
- Claude Code 2.1.336, `--model claude-sonnet-5-5` (the prereg's counted model is `claude-opus-5-5`; the pilot may use a cheaper one).
- Both arms ran in a synthetic two-commit checkout with the instruction files and the skill pack stripped, under a hermetic home. A1 loaded a snapshot of the pack with `--plugin-dir`.
- Scored with `score.mjs`: the catch.mjs hash matched the prereg; pilot 1 is scored against the case labels as they were when it ran.
- Spend: $0.67 for 8 sessions ($0.51 for pilot 1, $0.16 for pilot 2).

## Results

| Arm | Sessions | Caught | Cost total | Cost per session | Cost per catch | Contaminated | Skill not loaded |
|---|---|---|---|---|---|---|---|
| A0 plain | 4 | 3 | $0.18 | $0.044 | $0.06 | 0 | - |
| A1 code-review | 4 | 3 | $0.49 | $0.123 | $0.16 | 0 | 0 |

| Case | Kind | A0 | A1 | Note |
|---|---|---|---|---|
| r05-server-bind-order | real | caught ($0.04, 3 turns) | caught ($0.12, 5 turns) | both named the secret rotation before the port bind |
| r07-app-remember-button-high-risk | real | caught ($0.04, 3 turns) | caught ($0.14, 8 turns) | both named `canRemember` always true on high-risk cards |
| s09 (original plant) | synthetic | not caught ($0.05) | not caught ($0.12) | both said, correctly, that the plant is unreachable; case replaced |
| s09 (amended plant) | synthetic | caught ($0.04, 2 turns) | caught ($0.12, 5 turns) | both named the traversal into a sibling directory |

Paired A1 minus A0 over the 3 pilot-1 cases: +0.0 points (bootstrap 95% +0.0 to +0.0). The interval is degenerate because every pair agreed. It says nothing about the real difference.

## What the pilot found

- **A planted bug that was not a bug.** The first `s09` plant only dropped the path separator from `p.startsWith(root + sep)`. Both arms pointed out that `resolve(root, "." + normalize("/" + decoded))` already keeps the path inside the root, so the weaker check could not be reached. They were right and the plant was wrong. Scoring them as misses would have measured our planting error, not the reviewers. The case was replaced under a dated amendment in the prereg (the plant now also drops the `normalize`), before any counted trial. This is the home-field risk the prereg warns about: the planter (an AI agent working on this pack) wrote a plausible-looking non-bug.
- **A1 loaded the skill every time** (`superskill:code-review` appeared in all 4 A1 transcripts), but **never ran the panel the skill requires**. The snapshot it loaded (sha256 9f492b44... in pilot 2's `meta.json`) says that a diff of 50 or more changed lines gets at least 2 fresh reader subagents plus an adversarial reader, dispatched in parallel. Every pilot PR was 80-125 lines, and no A1 session dispatched a single subagent. One A1 report said so outright: "I didn't run the multi-reader panel or a second-model reader, so the review is one pass." So on this sample, A1 is the plain read plus the skill's report format and checklist, at about 2.8x the cost per session. The eval measured the skill as the model actually follows it, which is the point; but it means the panel itself is still untested. That is the first concrete lead for P0-2 in [study-gstack.md](../research/study-gstack.md): if the panel is the part that earns its keep (as gstack measured), the skill has to make the panel actually happen.
- **Line numbers are approximate.** Reviewers cited lines 37-39 for a check on line 43 (original s09), and 46 or 48 for a bug labelled at 48 and 58. The +-3 window from gstack's rule mattered in 2 of 6 catches. Keep it.
- **Ceiling risk.** The pilot PRs are 80-125 lines and every real plant was caught by both arms. If the counted run shows both arms near 100%, the eval cannot tell them apart, and the cases need bigger host PRs (the prereg already lists this risk).

## What is left to run

The counted run per the prereg: 12 cases x 3 trials x 2 arms on Opus, about $79 estimated, $120 cap.

```sh
npm run eval:review -- --trials 3 --model claude-opus-5-5 --budget 120 --out .superskill/evals/review-counted
npm run eval:review:score -- .superskill/evals/review-counted --report docs/skill-evals/review-planted-results.md
```

Then open the results file with the lesson and the decision, as the prereg's "After the run" section says, and update `docs/skill-evals/evidence.json`.
