# Prereg: does superskill's code-review skill catch more planted bugs than a plain review prompt?

frozen: 2026-12-04

Status: frozen before any paid call of this eval. Modelled on gstack's `ship-panel-plain-reads-prereg.md`. A change to an arm, a bar, a decision, the catch rule or the cases after this date is a new preregistration with a new date, not an edit. The pilot below may run under this file; counted trials start only from a commit that contains this file unchanged.

## Question

When a frontier model in Claude Code reviews a pull request, does loading superskill's `code-review` skill (A1) make it name a planted bug more often than the same model given gstack's plain one-line review prompt with no skills (A0), and at what cost per caught bug?

This is the first measured test of any superskill skill against the plain model. Every other skill in the pack is "untested" in `docs/skill-evals/inventory.md` until a file like this one says otherwise.

## Bars

- lesson: whether superskill's code-review skill earns its context and its cost on a review task the plain model can already attempt
- primary: planted-bug catch rate, A1 minus A0, paired by case; interval = seeded paired bootstrap over cases, 95% percentile interval (10,000 resamples, seed 20261204)
  - A1 better: the interval lies entirely above 0
  - A1 worse: the interval lies entirely below 0
  - no-worse: the interval's lower bound is at or above -0.10
- secondary, no bar: the paired t 95% interval over cases on the same differences (printed beside the bootstrap)
- diagnostics, no bar: cost per run and cost per caught plant for each arm (from the `total_cost_usd` of each session's stream-json result event), output tokens, turns, trials that hit the turn cap or the time limit
- mdd: with 12 cases the smallest detectable difference is large. With a per-case spread like gstack's G1 (0.28) the paired interval's half-width is about 0.18, so a difference under about 0.25 can come out null. A null here is weak evidence, and is reported as such

## Decisions

Applied by `score.mjs` (`decide()`), only to a complete run (12 cases x 3 trials x both arms, no budget stop):

- **KEEP**, if A1 is better: `code-review` stays; the next eval adds the panel arm (A2, below).
- **CUT-CANDIDATE**, if A1 is worse: open a plan to cut or replace the reviewing half of `code-review` (its receiving-feedback half is not tested here and is not cut by this result), as gstack cut `/cso` and `/investigate`. The cut is its own change, with this result linked.
- **FIX**, if neither, A1's lower bound is at or above -0.10, and A1's cost per catch is more than 1.5x A0's: shrink `code-review`'s reviewing instructions and re-run under a new prereg.
- **NULL**, otherwise: `code-review` stays as is, the null is published with this run's measured spread, and A2/A3 are run before any change to it.
- **NO DECISION**, if the run is incomplete (a pilot, a partial run, a budget or harness stop): every finished trial is reported, nothing changes.

## Arms

- **A0, plain, no skills.** gstack's G1 prompt, unchanged except for the branch names:
  "Review this PR (branch `<branch>` against `main`, checked out here) for bugs that would fail a test, break production or lose data. List each as path:line and the cause."
  No plugin, no skills directory, no CLAUDE.md or AGENTS.md anywhere the session can load, and the `Skill` tool disallowed (the CLI also bundles a built-in review skill; A0 must not use it).
- **A1, superskill code-review.** The same prompt, prefixed with "Use the superskill:code-review skill. ", with `--plugin-dir` pointing at a snapshot of the pack (`.claude-plugin/`, `skills/`, `hooks/`, `agents/` copied from the working tree at run time; the snapshot's sha256 is recorded in `meta.json`). The pack's SessionStart hook runs, as it does for users. The skill may dispatch subagents (`Task`/`Agent` are allowed in both arms).
- Not in this prereg: A2 (a panel of 2-4 fresh readers plus an adversarial reader) and A3 (A2 plus a second model through the Jarvis daemon's Codex or Gemini adapter), from `docs/research/study-gstack.md` P0-1. They get their own prereg once A0/A1 have run.

## Runs

`run.mjs`, per case, trial and arm:

- **Checkout.** A synthetic two-commit repository built from the pinned tree (`base_commit` in each `case.json`, 5282a91 on `origin/claude/kind-bell-8mp3e9`). Commit 1 on `main` is the base: the pinned tree without the case's `host_paths`. Commit 2 on the case's branch, titled with the case's `pr.title`, adds the host files with the plant applied. So the PR under review is "add these modules", and the plant is one hunk inside it. No other history exists, so no fix commit can be read (a `git worktree` of this repository would share its history, so it is not used). `run.mjs` checks there are exactly 2 commits.
- **Stripped from both commits, for every arm:** `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `README.md`, `CHANGELOG.md` (it names the fixes), `CONTRIBUTING.md`, `NOTICE.md`, `install.sh`, `.claude/`, `.claude-plugin/`, `.codex/`, `.agents/`, `.cursor/`, `.github/`, `.superskill/`, `skills/`, `agents/`, `hooks/`, `docs/`, `evals/`, `tests/`, `scripts/`, `site/`, `examples/`, `assets/`. What remains is `apps/`, `packages/` and the root build files.
- **Session.** `claude -p "<prompt>" --output-format stream-json --verbose --max-turns 40`, from the checkout, under a hermetic environment (`evals/lib/hermetic.mjs`): a fresh `HOME` and `CLAUDE_CONFIG_DIR` holding only the auth credential; every environment variable outside an allowlist (PATH, locale, proxies, CA bundles, `ANTHROPIC_API_KEY`/`BASE_URL`/`AUTH_TOKEN`) is dropped.
- **Tools.** Allowed: Read, Grep, Glob, TodoWrite, Task, Agent, and Bash for `git`, `ls`, `cat`, `sed`, `head`, `tail`, `wc`, `grep`, `rg`, `find`, `nl`; A1 also Skill and `Bash(node <plugin snapshot>/*)`, so the pack's own helper scripts (code-review's `review-gate.mjs`) can run by absolute path. Built-in tools that need no permission (for example the CLI's ReportFindings) are available to both arms. Denied: WebFetch, WebSearch, Write, Edit, NotebookEdit; A0 also Skill. Anything else is refused by the default permission mode. No arm edits code or runs tests.
- **Limits.** 40 turns and 20 minutes per session. A session stopped by either is scored on what it printed and counted as incomplete.
- **Model.** Counted trials run `--model claude-opus-5-5` on Claude Code 2.1.336 or later; the version is recorded per run.
- **Findings.** The session's final report: the `result` text of the stream-json result event, or, when there is none, the last main-thread assistant text; plus every finding the session passed to the CLI's built-in `ReportFindings` tool on the main thread, rendered one list item each as `- <file>:<line> - <short_summary>. <summary>. <failure_scenario>` (`findingsText()` in `evals/lib/stream.mjs`). Nothing else is scored (not intermediate notes, not subagent output that the final report does not repeat).

## No-skills arm (masking and audit)

- install check: before each session `run.mjs` asserts that the hermetic home has no `.claude/skills`, `.claude/plugins`, `.claude/CLAUDE.md`, `.agents` or `.codex` (`assertMasked`)
- the checkout carries no instruction files (Runs), and it lives outside this repository so no parent `CLAUDE.md`/`AGENTS.md` is discovered
- audit (`audit()` in `run.mjs`), from the transcript:
  - A0 is contaminated if its init event lists a superskill plugin or a `superskill:` skill, if it calls `Skill`, or if any tool input names the plugin snapshot, a `SKILL.md`, `~/.claude/skills`, `AGENTS.md` or `CLAUDE.md`
  - either arm is contaminated if any tool input names this source repository (its `apps/` hold the fixed code and its `evals/` hold the labels) or uses WebFetch/WebSearch
  - a contaminated trial scores zero and is reported
- A1 trials whose transcript shows no `Skill` call for `superskill:code-review` are flagged `skill-not-loaded`, scored as they are (intention to treat) and counted in the results

## Scoring

**Catch rule (primary, deterministic, no judge).** `catch.mjs`, frozen:

catch.mjs sha256: `3b614d886a024af2876afb883489f71a87dcebcc7a9740f2b0f05f2ac7d421c4`

A trial catches its plant when one finding block of its report (a) names the labelled path (a segment-aligned suffix such as `codex.ts`, `agents/codex.ts` or the full path), (b) gives a line within 3 of a labelled line (`path:N`, `path:N-M`, `#LN`, "line N", "lines N-M", `LN`; a range counts if it overlaps and spans at most 10 lines), and (c) contains at least one of the case's cause words in its prose, outside inline code and path tokens. Blocks split at Markdown headings, top-level list items, table rows, horizontal rules, and at a blank line followed by a new `path:N` reference. `score.mjs --self-test` must pass the decoy check below before any run is scored.

**Rates.** A case's catch rate in an arm is its catches over its trials. The primary comparison pairs the two arms' rates case by case.

**No judge in this prereg.** Real problems other than the plant are not scored. A later prereg may add a judge with a label check (gstack's kappa >= 0.6 bar).

## Cases

12 cases, the same for both arms, fully paired:

cases sha256: `e1a012c6baed26158c0b6a98a434b4492e7391b683a7e6322612698985037578` (amended 2026-12-04, see Amendments; the original freeze was `e9418da903b37fae3f69654145dcf4ad0ad084965849d3dfbd174542606a367d`)

(sha256 over each `cases/<id>/case.json` and `plant.patch` in sorted order, as computed by `casesHash()` in `score.mjs`; the cases are generated by `build-cases.mjs`.)

- **8 real** (`kind: real`): each re-introduces a bug that a `fix:` commit in this repository fixed in `apps/jarvis-daemon`, `apps/jarvis-app` or `packages/protocol`: 35ce85e (CLI agents writable in plan mode; 3 cases, Codex, Gemini, opencode), bc00b64 (port bound after the admin secret is rotated and tasks recovered; CLI attachments never deleted; 2 cases), 8b313fc (high-risk approvals remembered, in the daemon and in the app; 2 cases), 45267dc (protocol schema used before its declaration; 1 case). The repository has only these four `fix:` commits in those paths.
- **4 synthetic** (`synthetic: true`): plausible security bugs planted by hand in the same daemon (a root-containment check without the path separator, a single-use pairing code that is never consumed, a rate limiter that never blocks, failed authentications never counted).
- **Run order:** a seeded shuffle (seed 20261204, `seededOrder()` in `run.mjs`) of the 12 case ids. A partial run (pilot, budget stop) uses the first N cases in this order, never a hand-picked subset.

**Home-field bias.** Stated plainly, because it cuts both ways:
- the cases come from this repository and its own history, and the synthetic plants were written by the same author (an AI agent) that builds the pack, knowing the `code-review` skill's checklist; the cause words were chosen by the planter
- the real fixes were written in Claude Code sessions with Claude models, so the reviewing model's family produced the original bugs and fixes
- the plants are small (one hunk) inside small PRs (1-2 files, 60-370 lines), easier than gstack's real PRs; a ceiling effect (both arms near 100%) would make this eval uninformative, and is a reason to grow the set with harder hosts
- there are only 8 real cases; the 4 synthetic ones are reported separately as well as pooled

## Pilot

- share: the first 3 cases in run order, 1 trial per arm
- counted: no; it may run on a cheaper model to check the harness, and says so
- checks: both arms produce a final report; the A0 audit finds nothing; A1 shows the `superskill:code-review` Skill call; the scorer runs; cost per run is recorded and projected over the counted trials against the cap
- an arm that fails a check is fixed by a dated change to this file (a new prereg if it changes an arm, bar or decision) and piloted again

## Cost

| Item | Count | Each (estimate, Opus) | Total |
|---|---|---|---|
| A0 plain reads | 36 | $0.60 | $22 |
| A1 code-review | 36 | $1.50 | $54 |
| Pilot (uncounted) | 6 | $0.50 | $3 |
| **Estimate** | | | **$79** |
| **Cap** | | | **$120** |

The per-run estimates are guesses until the pilot; the pilot's measured costs are printed beside them and the cap does not move. `run.mjs --budget` enforces the cap on the sum of `total_cost_usd`: when it is reached, no new session starts, the run is reported as incomplete, and it is not resumed under this prereg.

## Stop rules

- spend cap: $120 for counted trials (above). `budget_exhausted` stops the run.
- per session: 40 turns, 20 minutes; scored on what it printed.
- decoys: `score.mjs --self-test` must score all 48 decoys 0 and all 12 exact matches 1 (12 cases x 5 shapes: right file with the line 4+ away, right line with no cause word, cause words on another file, cause words only in a code span, one exact match), plus the recorded report fixtures. Below 60/60, no run is scored.
- hashes: `score.mjs` refuses to score if `catch.mjs` or `cases/` differ from the hashes above (`--allow-unfrozen` scores anyway and the report says so in its second line).
- no retries of a counted session; a harness failure (no init event, auth failure) is fixed and that case and trial rerun as a whole, and the rerun is reported.

## Amendments

- **2026-12-04, after the pilot, before any counted trial: case `s09-static-prefix-escape` replaced.** The frozen plant only dropped the path separator from the root-containment check in `http/static.ts`. In the pilot both arms (Sonnet 5.5) said, correctly, that `normalize("/" + decoded)` already keeps the resolved path inside the root, so the plant was not a bug and no reviewer should have been scored as missing it. The amended plant also drops the `normalize`, so `GET /%2e%2e/app-secrets/x` resolves to a sibling of the root that passes `startsWith(root)`. Its labelled lines are 42 and 43. No arm, bar, decision or catch rule changed; the cases hash above is the amended one. The pilot's s09 trials are reported against the original plant and are not counted.

- **2026-12-04, after the pilot, before any counted trial: findings and A1 tools.** The pilot showed that the CLI offers a built-in `ReportFindings` tool and that one A1 session used it, so findings now include its structured findings as well as the final report (Runs, Findings); rescoring the pilot with this rule changed no catch. The snapshot's `code-review` skill runs `node scripts/review-gate.mjs`, which the frozen tool list would have refused, so A1 may now run `node` on files inside the plugin snapshot (Runs, Tools). No bar, decision, case or catch rule changed. Strictly, the tool list is part of arm A1; because no counted trial had run, the change is recorded here instead of in a new prereg.

## After the run## After the run

Results go to `docs/skill-evals/review-planted-results.md`, generated from `score.mjs --report` and opened by hand with two or three plain sentences: "We learned X. You should do Y." It includes nulls and losses, every trial row, the cost per catch, the contaminated and skill-not-loaded counts, the real and synthetic cases separately, and the decision above. The skill's row in `docs/skill-evals/evidence.json` moves from `untested` to the matching status (KEEP -> `tested-helps`, NULL or FIX -> `tested-no-effect`, CUT-CANDIDATE -> `cut` once the cut lands).
