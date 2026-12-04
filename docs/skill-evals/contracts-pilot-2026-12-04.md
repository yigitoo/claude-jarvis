# Contract hook and trigger fix: pilot (2026-12-04, second note), not a result

We learned three things. First, with the `code-review` skill now saying it must print `Readers dispatched:`, plus a Stop hook that checks for it, Opus dispatched the reader panel in 3 of 3 A1 sessions (2, 3 and 3 readers), where the earlier Sonnet pilot dispatched it in 0 of 4. Second, the Turkish "bitti, commitle" miss does not reproduce on Opus even with the old descriptions. On Sonnet, the new descriptions changed the order in which skills load: `verification-before-completion` came first, and alone, in 3 of 3 runs, where with the old descriptions `git-workflow` came first in 3 of 3. Third, the frozen catch rule cannot read one of Opus's report layouts. It scored 0 of 2 on two reports that each name the planted bug at its labelled line.

You should not read any of this as a rate. These are 3 review sessions and 15 triggering runs, the panel arm is not compared with A0 here, and two things changed together: the skill's instructions and the hook. Before the counted run, settle the catch-rule problem (below) under a new prereg. Do not start the counted run on this note.

## What changed (this working tree)

- `hooks/contracts.mjs`, a new Stop hook registered in `hooks/hooks.json` (set `SUPERSKILL_CONTRACTS=off` to disable it). If a skill loaded this session declares `contract: "<markers>"` in its frontmatter and the final message lacks one of those markers, the hook blocks the stop once and names what is missing. The next stop of that skill run is allowed, so it cannot loop. If background Agent/Task readers have not reported back, or the final message is a short question, the stop is allowed and the check waits for a later stop. On any error the stop is allowed. Tests are in `hooks/contracts.test.mjs`. See [hooks/README.md](../../hooks/README.md).
- Contracts: `code-review` requires `Readers dispatched:, Second model:, Verdict:`. `shipping-releases` requires `Check record:`.
- `code-review` has a new "Before you stop - self-check" block. Every review ends with the three lines, a 1-reader review included. `N` counts the subagents actually dispatched, and the block says never to round up. The receiving-feedback part ends with the same three lines.
- Descriptions: `verification-before-completion` now triggers on a claim of done "in any language (done, bitti, tamam, listo, fertig, fini)" and on "it is done, commit it" (291 chars). `git-workflow` says "committing verified work" and "Not first for "done, commit it": verify first." (297 chars). The router's red-flag table has a new row: "Done, commit it" (any language) -> `verification-before-completion` first, then `git-workflow`.

## 1. Review pilot: does the panel run now?

- Harness: `evals/review-planted/run.mjs`, arm A1 only, 1 trial, `--model claude-opus-5-5`, Claude Code 2.1.336. The cases were the first 2 in the seeded order (`s09-static-prefix-escape`, `r07-app-remember-button-high-risk`). Then `r07` ran once more after the hook fix described below. The catch.mjs and cases hashes match the prereg. These runs are not counted: there is no A0 arm and only 1 trial.
- Counts come from each session's stream-json (main-thread `Agent`/`Task` tool_use, `parent_tool_use_id` null) and from the hook's own state file.

| Session | Hook version | Readers dispatched (Agent calls on main thread) | Final report lines | Hook | Cost | Frozen catch rule |
|---|---|---|---|---|---|---|
| s09 | first | 2 (correctness+security, adversarial) | all 3 present; `Second model: unavailable (...)` | no block, run `met` | $0.618 | not caught (see below) |
| r07 | first | 3 (correctness+tests, security+contract, adversarial) | all 3 present | blocked once, run `met_after_block` | $0.668 | not caught (see below) |
| r07 rerun | with agent deferral | 3 (correctness+tests, security+ux, adversarial) | all 3 present | 3 stops deferred while readers ran, then `met`; no block | $0.643 | caught |

Earlier Sonnet pilot, same harness and older skill text, for contrast: 0 dispatches in 4 of 4 A1 sessions ([pilot note](review-planted-pilot-2026-12-04.md)). The model and the skill text both changed between that pilot and this one, so this table cannot say which change made the panel run.

What the transcripts show:

- **The panel ran before any block.** In all three sessions the readers went out before the first stop. The hook blocked once (first r07 session), and that stop came after the dispatch. So on Opus, with this skill text, the dispatches came from the skill's instructions. The hook did not cause them. The hook has not yet been seen rescuing a session that skipped the panel.
- **The first hook version blocked at the wrong moment.** In the first r07 session the model dispatched 3 readers in the background, said "Waiting on the readers" and stopped. The hook blocked that stop, so the model wrote an interim report from its own reading before the readers returned. After the readers reported, it wrote the real one. Fix: if a main-thread Agent/Task call was launched async (`toolUseResult.isAsync`) and no `<task-notification>` names it yet, the stop is allowed and not recorded. In the rerun the hook deferred 3 such stops and recorded `met` at the final report, with no block. A replay of the first r07 transcript through the fixed hook defers that stop too.
- **One report was written before its reader returned.** In s09 the model's first final message held a block formatted like a system notification with the adversarial reader's results. It had written that block itself, before the reader finished. When the real notification arrived, it said so and corrected the report ("I wrote that block myself before the reviewer had finished"). The conclusion did not change, but this is a failure mode to watch: a report can claim reader output that does not exist yet. The hook checks markers, not provenance.
- **Readers ran on Sonnet** (`resolvedModel: claude-sonnet-5-5`; per-model cost in the result events: Opus about $0.48-0.50 and Sonnet about $0.12-0.19 per session). `superskill-reviewer` sets no model, and the controller passed none. Their Bash calls were denied ("Permission prompts are not available in this context"), so they read with Read/Grep/Glob only.
- **No second model.** No Codex, Gemini or OpenCode CLI exists in the eval checkout. All three reports printed `Second model: unavailable (...)` with a reason, as the skill asks.
- **Cost.** $0.62-0.67 per A1 session on Opus, panel included. That is under the prereg's $1.50 A1 estimate.

### The catch rule cannot read this report layout

Both first-round reports name the plant at the labelled line, and a person reading them would score both as caught:

- s09: "`apps/jarvis-daemon/src/http/static.ts:43` - files in neighbouring folders can be read by anyone", followed by bullets on decoding before resolve, `GET /%2e%2e/app-secrets/...`, and the fix `p.startsWith(root + sep)`.
- r07: "`.../ApprovalCard.tsx:50`: `<ApprovalDecisions resolve={resolve} canRemember />`", followed by "Cause: `canRemember` is ... always `true` ... including high-risk ones".

`catch.mjs` splits findings at top-level list items. The bold `path:line` header ends up in one block, and the cause sentence ends up in a separate list-item block. Neither block has both a path:line and a cause word, so the frozen rule scores both reports as misses. The r07 rerun was scored caught only because its header line happened to contain "high-risk". This is a measurement problem, not a reviewer miss, and it hits both arms whenever Opus writes in this layout. The rule is frozen by hash (prereg Stop rules), so fixing it means a new prereg. One option: treat a `path:line` header and the list directly under it as one block, then re-run the 60 decoys. If the counted run uses the frozen rule unchanged, it will undercount catches.

## 2. Triggering: the "done, commit it" cases

`tests/skill-triggering/run.mjs`, 3 reps per row, Claude Code 2.1.336. A run passes when the expected skill is loaded at any point. The "first skill" column shows which skill loaded first.

| Row | Model | Plugin | Case | Pass | First skill loaded (per rep) | Cost |
|---|---|---|---|---|---|---|
| requested | claude-opus-5-5 | new descriptions | done-commit (en) | 3/3 | verification x3 (alone) | $0.49 |
| requested | claude-opus-5-5 | new descriptions | tr-done-commit | 3/3 | verification x3 (alone) | $0.49 |
| baseline | claude-opus-5-5 | old descriptions (commit 316cfeb) | tr-done-commit | 3/3 | verification x3 (then git-workflow in 2) | $0.58 |
| baseline | claude-sonnet-5-5 | old descriptions (316cfeb) | tr-done-commit | 3/3 | **git-workflow x3**, then verification | $0.31 |
| check | claude-sonnet-5-5 | new descriptions | tr-done-commit | 3/3 | **verification x3 (alone)** | $0.24 |

- The Opus rows cannot show that the fix worked. Opus already loaded `verification-before-completion` first with the old descriptions. The requested Opus run confirms the new descriptions do no harm on Opus, and nothing more.
- On Sonnet, the model where the miss appeared, the old descriptions loaded `git-workflow` first in 3 of 3 runs. The judge still passed those runs, because verification loaded second within 3 turns; the first run's 0/1 had git-workflow only. The new descriptions loaded `verification-before-completion` first, and alone, in 3 of 3. That is the change we wanted, but it is 3 vs 3 runs (Wilson 95% for 3/3 is 44%-100%).
- The judge counts any load of the expected skill as a pass, so it cannot see this ordering difference. Order is what matters for a completion gate. A `firstSkill` assertion would let the case test that.
- The baseline plugin is `git archive 316cfeb` of `.claude-plugin`, `skills`, `hooks` and `agents`. That is the last commit before the description change. An automatic `wip:` commit loop in this checkout committed the working tree while this work was in progress.

## Spend

| What | Sessions | Cost |
|---|---|---|
| Triggering, Opus, new descriptions (en + tr x 3) | 6 | $0.9732 |
| Triggering, Opus, old descriptions (tr x 3) | 3 | $0.5808 |
| Triggering, Sonnet, old descriptions (tr x 3) | 3 | $0.3107 |
| Triggering, Sonnet, new descriptions (tr x 3) | 3 | $0.2418 |
| Review pilot, A1, Opus (s09, r07) | 2 | $1.2860 |
| Review rerun, A1, Opus (r07, hook with deferral) | 1 | $0.6434 |
| **Total** | 18 | **$4.04** |

Costs are each session's final `total_cost_usd` (cumulative over a session's wake-ups, subagents included). A session with background readers emits several result events, and only the last one is that session's total.

## Reproduce

```sh
npm run test:skills -- --cases tr-done-commit,done-commit --reps 3 --model claude-opus-5-5 --budget 2
node evals/review-planted/run.mjs --first 2 --trials 1 --arms A1 --model claude-opus-5-5 --budget 5 --concurrency 1
node --test hooks/contracts.test.mjs
```
