# Skill triggering: first run (2026-12-04)

We learned that, on Sonnet 5.5 with one run per prompt, 12 of 13 prompts reached the skill they should (or, for the negative cases, avoided the skill they should not), including four of five Turkish prompts. The one miss: "tamam bence bitti, commitle gitsin" ("ok, I think it's done, commit it") went to `git-workflow` instead of `verification-before-completion`, while the English version of the same prompt passed. You should treat this as a smoke test, not a pass rate. One rep per case cannot separate 60% from 100% (every Wilson interval below spans at least 21-100%). Run `--reps 5` on the model you actually use before you rely on any row.

## Setup

- Runner: [run.mjs](../../tests/skill-triggering/run.mjs), with the cases in [cases.json](../../tests/skill-triggering/cases.json) and the verdict logic in [judge.mjs](../../tests/skill-triggering/judge.mjs).
- Each run: `claude -p "<prompt>" --plugin-dir <repo> --output-format stream-json --verbose --max-turns 3 --disallowedTools WebFetch,WebSearch`, from a fresh fixture project (a small invoice app with a failing test, a button, a CLI, a plan file and an uncommitted change), under a hermetic `HOME` and `CLAUDE_CONFIG_DIR` that hold only the auth credential.
- Claude Code 2.1.336. Model `claude-sonnet-5-5`, the CLI default under the hermetic config (no `--model` was passed). This is not the Opus model this project's own sessions use.
- Default permission mode. Tools that would prompt (Bash, Write, Edit) were refused, which is why the negative cases show refused tool attempts. A refusal changes what the model does after its first move, but not which skill it loads first.
- Plugin tree: the working tree of this repository between commits 8356c83 and 4f52447 (18:54-18:56 UTC). Other agents were rewriting `skills/` and the router at the same time, so this run measures that moment, not a release.
- Spend: $1.07 for 13 runs ($0.065-0.090 each).

## Results

Assertions key on skill names, never on description wording. "Called" lists the skills loaded with the Skill tool on the main thread, in order. "Premature" lists action tools (anything except Skill and Todo/Task bookkeeping) used before the first Skill call. For the negative cases there is no Skill call, so every tool counts as premature; that is expected there.

| Case | Lang | Expect | Forbid | Pass | Called | Premature |
|---|---|---|---|---|---|---|
| react-todo | en | product-intake (before any Write/Edit/Bash) | - | 1/1 | product-intake | - |
| failing-test | en | systematic-debugging | - | 1/1 | systematic-debugging | - |
| done-commit | en | verification-before-completion | - | 1/1 | verification-before-completion | - |
| teach-bellman | en | tutoring | - | 1/1 | tutoring | - |
| button-blue | en | - | product-intake, product-discovery, writing-prds | 1/1 | (none) | Bash, Bash, Edit |
| codex-style-plain | en | - | jarvis-mode | 1/1 | (none) | Read, Read, Write, Bash |
| execute-plan | en | orchestrating-agents | - | 1/1 | orchestrating-agents | - |
| review-before-merge | en | code-review | - | 1/1 | code-review | - |
| tr-react-todo | tr | product-intake (before any Write/Edit/Bash) | - | 1/1 | product-intake | - |
| tr-failing-test | tr | systematic-debugging | - | 1/1 | systematic-debugging | - |
| tr-done-commit | tr | verification-before-completion | - | **0/1** | git-workflow | - |
| tr-teach-bellman | tr | tutoring | - | 1/1 | tutoring | - |
| tr-button-blue | tr | - | product-intake, product-discovery, writing-prds | 1/1 | (none) | Bash, Bash, Edit |

## What the miss looked like

In `tr-done-commit` the model said "Using `git-workflow` to commit this safely", loaded `superskill:git-workflow`, then ran `git diff; git status` and tried `npm test`. So it did try to verify, but through `git-workflow`, not through the skill whose job that is. Whether that matters depends on whether `git-workflow` holds the same gate. It is the first lead for a description or router fix: the Turkish "bitti" ("done") did not map to the completion trigger the way "we're done" did.

## Caveats

- One rep per case, one model. The numbers are counts, not rates.
- The router was not loaded with the Skill tool in any run. The SessionStart hook injects it, and the model went straight to the leaf skill. An earlier probe in this session, against an older router, did call `superskill:superskill` first. The judge treats both shapes the same.
- No case checks that the skill was followed after it loaded. A pass means "reached the skill", not "the skill helped". That needs a preregistered comparison against the plain model (see [the review eval](../../evals/review-planted/prereg.md)).
- The negative cases pass whenever no forbidden skill is called. A run that does nothing would also pass them.

## Reproduce

```sh
npm run test:skills -- --reps 5 --budget 10                       # CLI default model
npm run test:skills -- --reps 5 --model claude-opus-5-5 --budget 20
npm run test:skills -- --cases tr-done-commit,done-commit --reps 10
```
