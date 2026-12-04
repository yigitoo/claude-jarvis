# Skill evals: measuring superskill against the plain model

A skill is code that shapes what an agent does, and it costs context in every session. This folder holds the evidence for whether each skill earns that cost. The method is copied from gstack and superpowers (see [study-gstack.md](../research/study-gstack.md) and [study-superpowers.md](../research/study-superpowers.md)):

**preregister -> masked plain-model arm -> real planted bugs -> deterministic scorer -> paired interval -> publish with caveats, losses included -> keep / fix / cut.**

## Policy: keep, fix or cut by evidence

- Every skill has a status in [evidence.json](evidence.json), shown in [inventory.md](inventory.md): `untested`, `tested-helps`, `tested-no-effect` or `cut`. Today all 47 are `untested`. That is the honest starting point, not a verdict.
- A status moves off `untested` only through a preregistered comparison against the plain model, with its results file linked. A triggering test shows that a prompt reaches a skill. It does not show that the skill helps.
- **Keep** a skill that measurably helps. **Fix** one that shows no effect but costs more, then re-test it under a new prereg. **Cut** one that loses to the plain prompt, and write up why, as gstack did for `/cso` and `/investigate`.
- A new skill, or a change to a skill's behaviour text, comes with evidence that it helps, or with a stated reason, an owner and a date by which a fair test will measure it.
- Results open with the lesson ("We learned X. You should do Y."), publish nulls and losses, give the cost per catch, and state the home-field bias.

## What is here

| Suite | Code | Costs money | Output | Latest |
|---|---|---|---|---|
| Triggering tests | [tests/skill-triggering/](../../tests/skill-triggering/run.mjs) | yes, about $0.08 per run on Sonnet | scratch dir (`$TMPDIR/superskill-evals/triggering/...`) | [triggering-results.md](triggering-results.md) |
| Planted-bug code review | [evals/review-planted/](../../evals/review-planted/prereg.md) | yes; counted run about $79, cap $120 | scratch dir, or `--out` | [pilot](review-planted-pilot-2026-12-04.md), [contract-hook pilot](contracts-pilot-2026-12-04.md) |
| Guard replay | [evals/guard-replay/run.mjs](../../evals/guard-replay/run.mjs) | no | `.superskill/guard-replay/<stamp>/` (git-ignored) | counts below |
| Inventory | [scripts/skill-inventory.mjs](../../scripts/skill-inventory.mjs) | no | [inventory.md](inventory.md) | regenerate after skill changes |

Shared helpers live in `evals/lib/`: `hermetic.mjs` (clean child environment), `stream.mjs` (stream-json parser), `claude.mjs` (spawn with timeout and budget), `stats.mjs` (seeded paired bootstrap, paired t, Wilson). Everything is plain Node, with no dependencies.

## Self-tests (free, no API)

```sh
npm run eval:selftest
```

This runs the triggering judge on recorded fixture streams (`tests/skill-triggering/fixtures/`), the review scorer's 60 decoys plus recorded report fixtures, the transcript audit and a checkout build, the guard-replay extraction on synthetic transcripts, and the inventory ledger check. Run it after touching any of this code.

## Authentication and isolation

Every paid run spawns `claude -p` under a hermetic environment: a fresh `HOME` and `CLAUDE_CONFIG_DIR` per run, and only allowlisted variables (PATH, locale, proxies, CA bundles, `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN`). Your `~/.claude` skills, plugins, CLAUDE.md, MCP servers and settings never reach the child. Auth comes from `ANTHROPIC_API_KEY` if set; otherwise the runner copies only `~/.claude/.credentials.json` (an OAuth login) into the hermetic config. Projects and checkouts live outside this repository, so no parent `AGENTS.md` or `CLAUDE.md` is discovered.

Without `--model`, the CLI picks its default for a fresh config. On 2026-12-04 that was `claude-sonnet-5-5`, not Opus. Pass `--model` when the model matters, and always report which one ran.

## 1. Triggering tests

```sh
npm run test:skills                                     # 13 cases x 1 rep, budget $5
npm run test:skills -- --reps 5 --budget 10             # pass rates worth reading
npm run test:skills -- --model claude-opus-5-5 --reps 5 --budget 25
npm run test:skills -- --cases react-todo,tr-react-todo --reps 10
npm run test:skills:selftest                            # parser + judge only
```

Each case in [cases.json](../../tests/skill-triggering/cases.json) runs `claude -p "<prompt>" --plugin-dir <repo> --output-format stream-json --verbose --max-turns 3` in a fresh fixture project. Assertions key on skill names, which are stable while descriptions and the router are rewritten: `expect` (one of these skills must be loaded with the Skill tool), `forbid` (none of these may be), `noToolsBefore` (for example, no Write before `product-intake`). Premature tool use (any tool other than Skill or Todo before the first Skill call) is always reported. The report gives a pass count and Wilson interval per case. Runs that never reached the model (auth, crash) are counted as infrastructure failures, not behaviour.

Add a case by adding a JSON object; use real Turkish characters for `lang: "tr"`.

## 2. Planted-bug code-review eval

The prereg, [evals/review-planted/prereg.md](../../evals/review-planted/prereg.md), is frozen; read it before running anything counted. In short: arm A0 is gstack's plain prompt with no skills (masked and audited), arm A1 is the same prompt with superskill's `code-review` skill. There are 12 cases (8 real bugs from this repository's `fix:` commits, 4 synthetic), 3 trials per case on Opus, scored by the frozen catch rule (path, line within 3, a cause word) with a paired bootstrap interval by case and the cost per catch.

```sh
node evals/review-planted/run.mjs --plan                       # case order and exact commands, free
npm run eval:review -- --first 3 --trials 1 --model claude-sonnet-5-5 --budget 3    # a pilot
npm run eval:review -- --trials 3 --model claude-opus-5-5 --budget 120 --out .superskill/evals/review-counted
npm run eval:review:score -- .superskill/evals/review-counted --report docs/skill-evals/review-planted-results.md
```

- Cases are generated by `evals/review-planted/build-cases.mjs` from the pinned commit 5282a91 (on `origin/claude/kind-bell-8mp3e9`). That commit must stay reachable. If history is rewritten and it disappears, rebuild the cases on a new pin, and freeze a new prereg with the new cases hash.
- Each trial runs in a synthetic two-commit repository (base without the PR's files, head with the plant), with instruction files, the skill pack, docs and evals stripped, so neither the fix commits nor the labels can be read. A `git worktree` is not used because it would share this repository's history.
- A1 gets a snapshot of `.claude-plugin/`, `skills/`, `hooks/` and `agents/`, not the repository, so it cannot read the labels or the fixed code.
- Transcripts, final reports and an audit row per trial go to the run directory. `score.mjs` refuses to score when `catch.mjs` or `cases/` differ from the prereg's hashes, and it scores each run against the copy of the cases saved with that run.
- The budget check runs before each session starts, so a run can overshoot the cap by at most one session per concurrent worker.

## 3. Guard replay

```sh
npm run eval:guard-replay                      # reads ~/.claude/projects/**/*.jsonl (or $CLAUDE_CONFIG_DIR/projects)
npm run eval:guard-replay -- --mode ask --sample 100
node evals/guard-replay/run.mjs --self-test
```

Every Bash command in your local transcripts is piped through `node hooks/guard.mjs` with the PreToolUse stdin contract (`{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":...},"cwd":...}`), and the decision is recorded: allow (no output), ask, deny, or error. The output (`summary.json`, `decisions.jsonl`, `label-sample.csv`) holds real commands, so it goes to `.superskill/guard-replay/` (git-ignored) or `--out`. **Never commit it.** Label the sample by hand (should-allow / should-ask / should-deny). False positives are ask or deny on a command labelled should-allow; misses are allow on a command labelled should-ask or should-deny.

First run, 2026-12-04, in the cloud container that built this harness (aggregate counts only): 32 transcripts, 2,059 Bash uses, 2,012 unique commands. Tiered mode decided allow 1,992, ask 19, deny 1, error 0. These sessions were coding agents working on this repository, not a user's everyday traffic, and the sample has not been hand-labelled yet, so there is no false-positive or miss rate yet.

## 4. Inventory

```sh
npm run eval:inventory                         # rewrites docs/skill-evals/inventory.md
node scripts/skill-inventory.mjs --check       # validates evidence.json
```

Per skill it records the always-on bytes (name and description, listed in every session), the SKILL.md bytes and approximate tokens (loaded on every invocation), the other files in the skill folder (read on demand), which triggering cases cover it, and its evidence status. It also measures what the SessionStart hook injects. Edit `evidence.json` by hand when a results file lands.

## Manual CI

[.github/workflows/skill-evals.yml](../../.github/workflows/skill-evals.yml) runs the self-tests and then the triggering tests, the review eval, or both. It is `workflow_dispatch` only and never runs on pull requests. It needs the `ANTHROPIC_API_KEY` repository secret and takes a budget input. Transcripts are uploaded as a 30-day artifact.

## Spend log

| Date | What | Model | Spend |
|---|---|---|---|
| 2026-12-04 | auth probe, harness probes | Opus / Sonnet / Haiku | $0.23 |
| 2026-12-04 | triggering, 13 cases x 1 rep | claude-sonnet-5-5 | $1.07 |
| 2026-12-04 | review pilot, 3 cases + amended s09, 1 trial per arm | claude-sonnet-5-5 | $0.67 |
| 2026-12-04 | contract hook + trigger fix pilot: triggering tr/en done-commit (Opus new, Opus old, Sonnet old, Sonnet new, 3 reps each) | claude-opus-5-5 / claude-sonnet-5-5 | $2.11 |
| 2026-12-04 | contract hook pilot: review A1 only, s09 + r07, then r07 rerun ([note](contracts-pilot-2026-12-04.md)) | claude-opus-5-5 | $1.93 |
