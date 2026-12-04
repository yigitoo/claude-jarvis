# gstack vs superskill: what the quality bar actually is

Read-only study. Reference: `/tmp/claude-0/s/838893576904/scratchpad/ref/gstack` (below: `G/`). Ours: `/home/user/superskill` (below: `S/`).

## TL;DR (blunt)

- **We copied gstack's words, not its machinery.** `S/skills/code-review`, `product-intake`, `shipping-releases`, `plan-review` already contain gstack's 4-gate blocker rule, AUTO-FIX/ASK, premise challenge, "name the person", Gate-C check record and so on, often nearly verbatim. gstack's quality comes from what sits *around* that prose: (1) a measured eval loop against the plain model, with a published cut list; (2) hooks and binaries that enforce the steps models skip; (3) a template generator that keeps shared rules in one place; (4) PR evidence bound to a commit SHA and checked by a tool.
- **Our default reviewer is the configuration gstack measured as losing.** `S/skills/superskill/prompts/reviewer.md` and `S/agents/superskill-reviewer.md` say "You do not dispatch subagents. Do the whole review yourself." gstack measured one plain read at **42.2%** of planted bugs against **78.9%** for its panel on Opus 5.5 (`G/docs/evals/ship-panel-plain-reads-results.md`). We ship the one-read arm as the default and only add a panel at "roughly 200+ changed lines" (`S/skills/code-review/SKILL.md` Part 1 step 5).
- **We have zero measurements.** No evals, no baseline arm, no cut list. `S/README.md` says its own transcript is "illustrative... numbers are examples". Meanwhile `S/skills/building-ai-features` tells users to keep a golden set and run evals in CI. The pack is itself an LLM feature and has neither.
- **Our guard is opt-in, has no tests, and misses basic cases.** These all passed `node hooks/guard.mjs --test` with "allow": `bash -c "rm -rf ~"`, `rm -rf ~/projects`, `find . -delete`, `git checkout -- .`, `git push origin --delete main`, `git branch -D`, `dropdb prod`, `redis-cli FLUSHALL`, `psql -c "DELETE FROM users"`, `prisma migrate reset --force`, `aws s3 rm --recursive`, `docker system prune -af`, `git stash drop`, `sh -c "git reset --hard"`. gstack's guard is on by default, about 1,900 lines, and measured at 98.1% recall on 254k replayed commands.
- **We have broken internal paths our checks don't see.** `S/agents/superskill-backend.md`, `superskill-marketing.md` and `superskill-reviewer.md`, plus `S/skills/superskill/prompts/marketing-implementer.md`, tell agents to read files from an old layout that no longer exists: `backend/data.md`, `backend/api-design.md`, `frontend/ui-taste/GUIDE.md`, `engineering/qa.md`, `marketing/copywriting.md`, `marketing/launch.md`. `node scripts/check-links.mjs` and `check-skills.mjs` both report OK. gstack generates its skill files from templates and runs a freshness check in CI (`gen:skill-docs --dry-run`), so this class of drift fails the build.
- The single thing to copy in spirit: **a preregistered planted-bug eval of `code-review`.** Run it against a masked plain-model arm, publish the number with its caveats, then keep, fix or cut each part on that evidence. Everything else on the upgrade list is secondary.

---

## 1. gstack's quality mechanisms (with evidence)

### 1.1 Review panel design
Where it lives: `G/review/SKILL.md.tmpl`, `G/scripts/resolvers/review-army.ts`, `G/review/specialists/*.md`, `G/review/references/blocker-gate.md`, `G/review/sections/adversarial.md`.

- **Specialists are dispatched by scope signals.** `gstack-diff-scope` emits `SCOPE_AUTH/BACKEND/FRONTEND/MIGRATIONS/API`. Testing and maintainability always run at 50+ lines. Security runs "if SCOPE_AUTH=true, OR if SCOPE_BACKEND=true AND DIFF_LINES > 100". A red-team reader is added above 200 lines.
- **Parallel and fresh context:** "Launch ALL selected specialists in a single message ... Each subagent has fresh context — no prior review bias."
- **Machine-readable output.** Each specialist emits one JSON line per finding (`severity, confidence, path, line, category, summary, fix, fingerprint, specialist`, optional `test_stub`, `cause`). "`NO FINDINGS` alone is the expected, complete result for a clean diff; never invent an item."
- **Adaptive gating:** `gstack-specialist-stats` tags readers with "0 findings in 10+ dispatches" as `[GATE_CANDIDATE]` and skips them.
- **The adversarial pass and second-model review are always on.** "Every diff gets the Claude adversarial pass and, whenever its preflight is ready or unverified, the Codex second-model review; both are required." A roughly 50-line preflight classifies Codex as `disabled/not_installed/not_authed/quota_exhausted/...`. Missing coverage is reported as missing, never as clean.
- **The 4-gate blocker rule is enforced by a binary, not prose.** Findings are piped to `gstack-review-precision gate --repo .`, which checks that `path:line` exists, that the verbatim `quote` matches the file on disk, that `trigger`, `executionTrace` and `callerGuardChecked` are present, filters banned classes and dedups by root cause (`G/review/references/blocker-gate.md`, "Executable helper").
- **Skill contracts via a Stop hook.** The frontmatter `contract:` requires the markers `Dispatching N specialists:`, an adversarial dispatch, an outside voice and report labels. The Stop hook blocks once if they are missing. README: "42 of 66 sessions ran the specialist reviewers only after the contract hook blocked a premature stop."
- **Gate integrity.** `G/review/gate-integrity.md` catalogs agent shortcuts such as a test removed, a golden regenerated, a tautological test, a suppression pragma, `--no-verify`, a relaxed timeout, or "zero-run green". `gstack-gate-diff` scans the diff for them.

### 1.2 Planted-bug evals vs the plain model, and deleting losers
Where it lives: `G/docs/evals/*-prereg.md` and `*-results.md`, `G/docs/cut-skills.md`, `G/docs/inventory.md`, `G/ETHOS.md` sections 8 and 9, `G/test/helpers/hermetic-env.ts`, `G/scripts/eval-*.ts`.

- **Preregistration is frozen before any paid call.** `ship-panel-plain-reads-prereg.md` says: "frozen: 2026-11-22 ... locked at merge, before any paid call". It fixes the arms, the bars ("no-worse when the paired 95% interval's lower bound is at or above −0.10"), the decisions for each outcome, the MDD ("about 0.15 on catch rate at 80% power") and the budget.
- **The no-gstack arm is masked.** "Each plain read runs as a separate Unix user ... whose home holds no gstack". Before each session the harness checks `test ! -e ~/.claude/skills`. Transcripts are audited, and "a trial that read or loaded one is contaminated and scores zero".
- **Cases are real bugs.** "All 30 plants are real bugs that gstack later fixed, brought back into real gstack pull requests." 30 cases, 3 trials each.
- **Scoring is deterministic first.** "A trial catches its planted bug when a finding ... names the labelled path, a line within 3 of the labelled line, and at least one cause word" (frozen `catch.py`, with its sha recorded). The LLM judge is secondary and must pass a label check, kappa ≥ 0.6 against 120 blind labels. When it failed (0.51), its numbers went unpublished: "no real-problem number is published."
- **Results lead with the lesson.** "We learned that a single plain 'review this PR' prompt misses far more planted bugs ... You should keep /ship's review panel". Nulls are published, including "Neither model met the no-worse bar." A "Why null?" cycle asks: did the part run, do the tasks fit, was there enough power, can the model do it unaided?
- **Losers are deleted.** From `cut-skills.md`: "/cso ... a plain 'audit this repo for security problems' request named more of them than /cso, in three tries (8 of 51 vs 12 of 51)" and "/investigate: 50.0% vs 47.2% ... each passing fix cost about 43% more". Both were removed.
- **Every part has an evidence status.** `G/docs/inventory.md` ranks parts by tokens per run and gives each a status (helps / no-effect / hurts / untested-with-plan / safety). It honestly shows 1 helps, 1 no-effect, 17 untested with a plan and 48 with no plan. `bin/gstack-inventory --check` validates the ledger. ETHOS 9 "Earn Its Place": "A new part comes with evidence that it helps on frontier models, or with a stated reason, an owner and a date by which a fair test will measure it."
- **The README states the measured numbers with their caveats,** including home-field bias, cost multiples (8.9x for `/review`) and the fact that "Opus 5.5 completed the full sequence in 0 of 20 reviews". It also says "The plan reviews have not shown a measured gain yet."

### 1.3 Template and preamble system
Where it lives: `G/scripts/gen-skill-docs.ts`, `G/scripts/resolvers/*.ts` (about 50 resolvers), `G/scripts/resolvers/preamble.ts` plus `preamble/*.ts`, `*/SKILL.md.tmpl`, `*/sections/*.md.tmpl` with a `manifest.json`.

- The pipeline is "read .tmpl → find {{PLACEHOLDERS}} → resolve from source → format → write .md". `--dry-run` "exit 1 if different from committed file" is used by CI. Generated files carry `<!-- AUTO-GENERATED from ... do not edit directly -->`.
- **Preamble tiers.** Each skill declares `preamble-tier: N`. T1 gets core, voice (trimmed) and completion status. T2 adds ask format, completeness, context recovery, confusion protocol, the **Claims Need Evidence** kernel and context health. T3 adds repo mode and search-before-building. Tier 2+ preambles are hoisted into a shared `sections/preamble.md` so the cost is paid once.
- **The evidence kernel is budgeted and pinned by a test** (`generate-evidence-directive.ts`, `KERNEL_MAX_BYTES = 800`). Its five bullets: verbatim error before claiming a limitation; "name the command and the revision"; state the evidence kind, "a mock is not a live check"; disclose missing coverage; "A checked null result ... is a success".
- **Lazy sections.** `{{SECTION:x}}` and `{{SECTION_INDEX}}` keep the entry SKILL.md small, and section files are read on trigger. A per-host render covers Claude, Codex and others, with model overlays.
- **The context bill is generated and checked in CI** (`G/docs/context-bill.md`). The default install is the Core-10 skills, about 2.2k passive tokens, "cutting passive overhead by 74%".

### 1.4 Safety guard
Where it lives: `G/careful/SKILL.md.tmpl`, `G/careful/bin/check-careful.sh` (1,891 lines), `hook-extract.sh`, `mask-commit-message.awk`, `G/guard`, `G/freeze`.

- **It is registered by `./setup` and on by default.** "`./setup` registers this check for every session (`destructive_guard`), so it runs even when /careful is never loaded."
- **It splits chains and nested shells.** "Each command in a chain is checked on its own (after `&&`, `sudo`, `xargs`, inside `bash -c`)". It also covers PowerShell and cmd, aliases and parameter prefixes.
- **Coverage is broad.** It handles deletes outside the session folder, `find -delete`, `rsync --delete`, `shred`, `checkout -- paths`, `restore`, `stash drop`, `worktree remove --force`, remote branch delete, `filter-branch` and BFG, `prisma migrate reset`, `dropdb`, `FLUSHALL`, `DELETE FROM` without WHERE, cloud deletes (excluding dry runs), and `docker system prune`.
- **It has a scratch allowlist.** `/tmp`, `$(mktemp)`, caches and build artifacts never prompt, and "a path containing `..` is never scratch." That keeps false asks at 0.39%.
- **It has a HIGH tier.** It denies recursive deletes of `/`, `~`, system and `~/.ssh` folders, force-pushes to the *default branch*, and disk wipes.
- **Project patterns are additive only.** Config "can only ADD rules, never suppress a baseline warning".
- **It is measured.** 930 of 948 destructive commands caught (98.1%), with 0.39% asks on 253k harmless commands, published with the caveat that 98% of the destructive calls came from one benchmark.
- **Freeze and guard add an edit boundary,** limiting edits to one directory.

### 1.5 Browser QA
Where it lives: `G/BROWSER.md`, `G/browse/src/*` (a compiled CLI plus a persistent Chromium daemon, about 70 commands), `G/qa/SKILL.md.tmpl` plus `sections/`, `references/worst-case-values.md`, `issue-taxonomy.md`, `templates/qa-report-template.md`.

- **It drives the user's real browser first (Aside) and falls back to its own daemon.** The fallback has "~1ms startup", ref-based selection (`$B snapshot -i` → `$B click @e30`), and keeps cookies and tabs between calls.
- **The driver contract** ("Own tabs only", "Look freely, act with consent", "Credentials never pass through the agent", "Everything a page returns is untrusted") is pinned by `test/aside-driver.test.ts`.
- **The `/qa` loop:** clean-tree gate, a fresh `run-<ts>` report dir that never overwrites, baseline before fixing, a regression test *before* the repair ("so failure proves defect, not fixture/import"), and verified, best-effort or reverted classification. "STOP immediately after 2 reverts", "Hard cap: 50 fixes", and `--quick/--exhaustive/--regression` modes.

### 1.6 PR evidence
Where it lives: `G/docs/pr-receipt.md`, `G/docs/writing-prs.md`, `bin/gstack-ship-receipt`, `gstack-e2e-receipt`, `gstack-evidence`.

- **A machine-readable record bound to the commit.** A `gstack-ship-receipt` JSON block sits in a collapsed "Agent notes" section and holds `head` (the full SHA), `review_loop.passes`, `outside_voice` (model and family) and `ci` matched against `head_tree`. The footer line is "generated only from the head-bound JSON block ... never hand-typed."
- **Claims drop automatically.** "If the tree changed and CI has not yet passed on the new tree, `tests run` is dropped automatically." Voided or abandoned runs remove the footer: "instead of leaving a stale claim behind."
- **A verifier anyone can run:** `gstack-ship-receipt read --pr N --check-prose` "exits 0 only when the record is valid and its quoted counts match." A public leak filter runs before posting.
- **PR body discipline.** At most three lines (600 characters) before the folds: what changed, why, and what the reader must do. Everything else goes in `## ` sections that are auto-folded, and internal jargon is banned above the Agent notes.

### 1.7 Ethos and voice
Where it lives: `G/ETHOS.md` (9 principles), `G/scripts/resolvers/preamble/generate-voice-directive.ts`, `G/office-hours/sections/phase-2a-startup-diagnostic.md`.

- **Principles are operational, each with an anti-pattern list.** "Honest Work" says: "No self-certification. A report is a claim until it is re-executed." "Explain the Number" says: "A pass rate without the trial count" is an anti-pattern. Its write-up checklist: words match the page; every number names its source "read at the current head"; and "A fresh model reads it cold, once."
- **Voice.** "Direct, concrete, builder-to-builder. Name the file, function, command, and user-visible impact." It carries a banned AI-vocabulary list, a good/bad example ("auth.ts:47 returns undefined when..."), and a **bounded closer**: status reports stay under 250 words and open with `Failed or skipped:` / `Unverified:` / `Also changed:`.
- **Office-hours posture.** It opens with a reality check ("Has it produced one real outcome yet ... Name them."), ranks demand ("prepay > signed contract > paid pilot > priced LOI > ... > praise"), bans phrases ("That's an interesting approach"), and requires a mandatory assignment plus a `KILL/CONTINUE` line with a date and a falsifiable test.
- **Write-ups before shelving.** `G/docs/shelved-attempt.md`: "when we try things and fail we must document it before we shelve."

---

## 2. What we have, mechanism by mechanism

| Mechanism | Ours (evidence) | Verdict |
|---|---|---|
| Review panel | `S/skills/code-review/SKILL.md` has a lens table, the 4-gate Critical rule (copied), one-root-cause, and AUTO-FIX/ASK. **But** the panel is conditional ("Roughly 200+ changed lines ... dispatch one reviewer per lens"). The default reviewer prompt forbids subagents (`prompts/reviewer.md`: "You do not dispatch subagents"; `agents/superskill-reviewer.md` has `disallowedTools: ... Agent`). The second model is "optional". There is no adversarial pass, prose output instead of JSONL, no tool that verifies `path:line` or quotes, no specialist checklists as separate files (one `references/lenses.md`), no hit-rate gating and no Stop-hook contract. The 4-gate rule even lost gstack's "verbatim quote" requirement ("You re-read the code at that line"). | **Weak.** The rules are present but unenforced, and the default is the measured-losing configuration. |
| Planted-bug evals vs plain model | Nothing. No `evals/`, no baseline arm, no results, no cut list. `S/skills/writing-skills` has a superpowers-style "RED baseline without the skill" rule for *authoring*, but there is no stored scenario, run log or number anywhere in the repo. | **Missing.** |
| Template / preamble | None. 47 hand-written SKILL.md files. Shared rules are copy-pasted: `DONE_WITH_CONCERNS` appears in 13 files; the anti-slop list in `copywriting` is "Aligned with section 2 ... same list" of `ui-taste/references/anti-slop.md` and kept in sync by hand. `scripts/check-skills.mjs` checks only frontmatter and links. The stale paths in 4 agent and prompt files prove the drift is real. | **Missing.** |
| Context budget | About 22.5 KB of always-on descriptions (~5.6k tokens, 47 skills, no packs) plus a 13.7 KB router that `hooks/session-start.mjs` pushes on every session ("Before any response ... invoke the `superskill:superskill` router"). That is roughly 2.5x gstack's default passive load before any work starts, and nobody has measured whether it helps. | **Weak.** |
| Safety guard | `S/hooks/guard.mjs`, 205 lines, is **opt-in** ("Enabled by default? No"). It has no test file and covers about 10 patterns. It fails on nested shells and home subpaths (see TL;DR) and has no scratch allowlist logic, no PowerShell support and no measurement. Good: tiered deny/ask, fail-open, a `--test` mode. | **Weak.** |
| Browser QA | `S/skills/browser-qa/SKILL.md`: the process is solid and mostly mirrors `/qa`. It has Fix/Report/Regression modes, worst-case seed data, a failing test before the fix, verified/best-effort/reverted classification, stop after 2 reverts, and screenshots as evidence. Tooling is borrowed: "Playwright ... Claude in Chrome ... No browser at all: say so". There is no persistent browser tool, no ref-based CLI and no per-run report dirs. | **Present (process), weak (tooling).** Do not build a browser. Standardize on Playwright MCP or Claude in Chrome. |
| PR evidence | `S/skills/superskill/templates/pr-body.md` and `shipping-releases` have a "Check record" table (Check / Command / Result / When). It is hand-filled prose: "Never fill it from memory" is an instruction, not a check. There is no SHA binding, no record JSON, no verifier and no auto-drop on a new commit. The body is a 7-section wall, not 3 lines plus folds. | **Weak.** The concept is present, the mechanism is missing. |
| Ethos | `S/docs/PHILOSOPHY.md` plus Iron Laws and rationalization tables in each skill (a superpowers inheritance, good for discipline). There is no "earn its place" rule, no "explain the number" rule, no write-up checklist and no shelved-attempt rule. The README makes unmeasured claims ("designs without AI slop", "secure and scalable"). | **Weak.** |
| Voice | Router rule 8 covers the user's language. Copy-side anti-slop is strong (`copywriting`, `content-and-social`, `ui-taste/scripts/slop-scan.mjs`, which is a real mechanical check). There is no agent-voice directive for status reports: no bounded closer, no `Failed or skipped / Unverified / Also changed` header, no banned-vocab rule for the agent's own prose. | **Weak.** Strong for marketing copy, missing for agent output. |
| Stop-hook / contract enforcement | None. The only hooks are SessionStart (a reminder) and the opt-in guard. | **Missing.** |
| Memory (gbrain vs Jarvis brain) | Jarvis Markdown brain over MCP. AGENTS.md says "search it before asking ... write decisions back". `product-intake` step 1 has `brain_search`. gstack wires memory into the skill frontmatter (`gbrain: context_queries:`) and feeds past "pitfall" learnings into each review specialist's prompt. | **Present but passive.** Nothing injects past pitfalls into reviews. |

---

## 3. Skill-specific weaknesses vs gstack

### code-review (`S/skills/code-review/SKILL.md`, `prompts/reviewer.md`, `agents/superskill-reviewer.md`)
1. **The default is a single reader.** Measured: one plain read got 42% vs 79% for the panel, and a second plain read added +17.8 points on Opus. Ours escalates to multiple readers only at 200+ lines or for auth, money, migrations or PII, and even then "drop findings that only one lens raised without evidence". gstack's data says the uniquely-found plants come from single readers (in-panel table: first-pass reader "only one to name it" 7, second-model 3).
2. **The second model is "optional".** gstack's most robust finding is that the second-model reviewer added +14.4 points (Opus) and +10.0 (Sol) with both intervals above zero. We already own the plumbing: `apps/jarvis-daemon` runs Codex, Gemini CLI and OpenCode headless. We just don't use it for review.
3. **There is no adversarial pass** ("Think like an attacker and a chaos engineer") and no red-team reader for large diffs.
4. **The evidence gate is honor-system.** There is no JSONL schema, no verbatim `quote` field, no script that re-opens `path:line`, and no dedup by fingerprint.
5. **Reviewer output is prose.** It can't be merged, deduped or scored, and so it can't be evaluated. gstack's JSONL is what made its eval possible.
6. **There is no gate-integrity scan** (removed or skipped tests, regenerated snapshots, `--no-verify`, relaxed timeouts, zero-run green). The tests lens in `lenses.md` gestures at "tests that cannot fail" only.
7. **The reviewer agent points at non-existent files** (`backend/data.md`, `frontend/ui-taste/GUIDE.md`, `engineering/qa.md`, ...).
8. "Fix loops are capped by `orchestrating-agents`". That is fine, but there is no Stop-hook contract, so a model can end the review without having run the lenses at all. gstack measured that this happens in most sessions (42/66).

### shipping-releases (`S/skills/shipping-releases/SKILL.md`, `templates/pr-body.md`)
1. **Ship does not run the review.** It assumes "the final whole-branch review is clean or adjudicated". gstack's `/gstack-ship` *is* the panel run plus tests plus docs audit, which makes it the one entry point that guarantees review happened.
2. **The check record is typed by the model.** There is no `head` SHA, no `head_tree` and no way to detect that a commit landed after the checks. "When: this session" is not evidence.
3. **The PR body is long.** It has 7 sections and no 3-line top. gstack's "Real PR check record" is a reviewer-facing artifact. Ours is a template.
4. **Nothing enforces "never fill it from memory".** A tiny `check-record` runner that executes the commands and writes JSON (cmd, exit code, counts parsed, sha, timestamp) would make the record unforgeable by accident.
5. **Missing gstack details:** dedup guards so that re-running ship never double-bumps, double-pushes or double-opens a PR ("Steps 12, 17 and 19 prevent duplicate bumps, pushes and PRs"), and a terminal `RESULT:` line.

### product-intake / product-discovery / plan-review
1. **The content is largely present, but the sharp parts live in optional references.** The office-hours reality check, demand ranking and banned phrases are in `S/skills/product-intake/references/premise-challenge.md`, not in the SKILL body. gstack puts "Ask this ONE question first ... Name them." at the top of the startup diagnostic and makes it unskippable.
2. **The output contract has no falsifiable close.** gstack requires "Mandatory assignment (1 date + 1 number) + Kill/Success line (`KILL/CONTINUE` ... with date + falsifiable test)" and a `DESIGN_DOC: ok` validation before success. Our discovery has kill lines in the assumptions map, but intake can end without an assignment.
3. **No mode split.** gstack has explicit Startup versus Builder mode ("Never kill the vibe" for hobby work). Ours handles this in one table row in a reference file.
4. **plan-review mirrors autoplan structurally**: CEO → design → DX → eng last, mechanical/taste/user-challenge, one gate. Two gaps: there is no outside voice, and gstack itself says plan reviews "have not shown a measured gain yet". We should not invest more here until the code-review eval exists.

### Marketing (positioning, copywriting, launch-planning, content-and-social, seo, growth-experiments)
gstack has no marketing skills, so the comparison is against its writing mechanisms. Our copy rules are good: proof next to every claim, a banned-words list, FTC notes, and slop-scan.mjs. The weaknesses:
1. **No claim-to-source check.** gstack's write-up checklist ("The words match the page"; "Every number ... names its source"; "A fresh model reads it cold, once") is exactly what launch posts and landing copy need. We tell the writer to attach proof. Nothing makes a second reader trace each claim to the PRD, shipped code or a measured number.
2. **No marketing review lens.** `code-review` lenses cover code. The copy deck and launch post never get an independent reviewer. The router says L work gets "marketing review", but no skill or prompt defines it.
3. **The marketing implementer prompt is broken.** `S/skills/superskill/prompts/marketing-implementer.md` and `S/agents/superskill-marketing.md` tell the agent to read `marketing/copywriting.md`, `marketing/launch.md`, `marketing/seo.md` and `marketing/growth.md`, none of which exist. The marketing agent is working without its playbooks.
4. **Our own README fails our own copywriting rules.** It has unsourced claims, and "illustrative" numbers sit in the hero transcript.

### security-hardening / threat-modeling
These are our `/cso`. gstack **deleted** `/cso` because a plain "audit this repo for security problems" found more published advisories (12/51 vs 8/51). We have no evidence ours beats the plain prompt. It is a prime candidate for the second eval, and for a cut if it loses.

---

## 4. Prioritized upgrade list

Sizes are rough. "Lines" means new code or markdown.

### P0-1. A measured eval loop, starting with code-review (the highest-leverage item)
Copy the method, not the infrastructure.
- **`S/evals/review-planted/cases/`**: start with 15 cases, grow to 30. Mine `git log` of `apps/jarvis-daemon`, `apps/jarvis-app` and `packages/protocol` for `fix:` commits. For each one, re-apply the bug on a branch and keep the label (`path`, `line`, 2-5 cause words) in `case.json`. Real bugs from our own history only. State the home-field bias in the results.
- **`S/evals/review-planted/prereg.md`**, frozen before the first paid run. It must fix:
  - arms: A0 is a plain prompt with *no skills*, using G1's exact prompt: "Review this PR ... for bugs that would fail a test, break production or lose data. List each as path:line and the cause." A1 is the current `code-review` (single reviewer). A2 is a panel (2-4 fresh readers plus an adversarial reader). A3 is A2 plus a second model through the daemon's Codex or Gemini adapter.
  - trials: 3 per case.
  - the catch rule: path match, line within ±3, a cause word.
  - bars: a paired 95% interval on catch rate, plus cost per catch.
  - the decision for each outcome.
  - the budget cap.
- **`S/evals/review-planted/run.mjs`**, about 300-400 lines and zero dependencies:
  - It checks out each case and runs `claude -p` with a **masked** config: a fresh `CLAUDE_CONFIG_DIR` and `HOME` with no `~/.claude/skills`, no plugin, `--disallowedTools WebFetch,WebSearch`, and no AGENTS.md or CLAUDE.md in the case checkout.
  - It saves transcripts and greps them for reads of `superskill`, scoring contaminated trials as zero.
  - It writes `results.jsonl`.
- **`S/evals/review-planted/score.mjs`**, about 120 lines: the deterministic catch rule plus a paired bootstrap or t interval by case.
- **`S/evals/README.md`** plus **`S/docs/cut-skills.md`**: the results file opens with "We learned X. You should do X." It includes nulls, then a **keep / fix / cut** decision per part.
- **Expected outcome and why it matters:** it will probably confirm gstack's finding (single read < panel) and justify P0-2 with *our own* number. If our panel doesn't beat A0, cut it down.
- Rough cost: 15 cases × 3 trials × 4 arms = 180 runs, about $150-300 on Opus.
- **Second eval, same harness:** `security-hardening` vs "audit this repo for security problems" on 10-20 historical security bugs or advisories in our stack. Cut it if it loses, as gstack did with `/cso`.
- **Then an inventory:** `S/docs/inventory.md`, a table of skill, always-on tokens, invoked tokens and status (helps / no-effect / hurts / untested + plan + date / safety). Generate the token column with a 60-line script. Most rows will say "untested". That is the honest starting point gstack also shows.

### P0-2. Make the default review a small panel with a second model
- `S/skills/code-review/SKILL.md` Part 1 step 5: replace "Scale with risk. Roughly 200+ changed lines ..." with:
  - **always** at least 2 fresh readers (correctness+tests, plus security or contract by scope);
  - **plus** an adversarial reader ("think like an attacker and a chaos engineer");
  - **plus** a second-model reader when a CLI is available (Codex, Gemini or OpenCode, via the same adapters `apps/jarvis-daemon` already has).
  - Under 50 lines, one reader plus the adversarial pass is enough.
  - Missing second-model coverage is printed as `Second model: unavailable (<reason>)`, never omitted.
  - Size: about 40 lines changed.
- `S/skills/superskill/prompts/reviewer.md`: make the output JSONL, one finding per line, with `severity, confidence, path, line, quote, trigger, trace, guards_checked, summary, fix, lens, fingerprint`, plus a final human-readable verdict. Add `NO FINDINGS` as a valid complete result. Add a `quote` requirement to the Critical gate. About 30 lines.
- **New `S/skills/code-review/scripts/review-gate.mjs`**, about 150-200 lines. It reads the JSONL, re-opens each `path:line`, checks that `quote` appears within ±3 lines, and demotes Criticals that are missing `trigger` or `guards_checked` to Important. It dedups by fingerprint or same file within 5 lines, merges `confirmed by:`, and prints the final report. This is our `gstack-review-precision`.
- New `S/skills/code-review/references/adversarial.md` (about 40 lines) and `references/gate-integrity.md` (about 60 lines: removed or skipped tests, regenerated snapshots, `--no-verify`, relaxed thresholds, swallowed exceptions, zero-run green).

### P0-3. Fix the broken paths and make CI catch them (small, do it today)
- `S/agents/superskill-backend.md:17`, `superskill-marketing.md:18`, `superskill-reviewer.md:19`, `S/skills/superskill/prompts/marketing-implementer.md` (the "Playbooks" list), and `prompts/reviewer.md:58` ("ui-taste GUIDE"): point them at the real sibling skills (`../security-hardening/SKILL.md`, `../copywriting/SKILL.md`, `../launch-planning/SKILL.md`, `../seo/SKILL.md`, `../growth-experiments/SKILL.md`, `../ui-taste/SKILL.md`, `../verification-before-completion/SKILL.md`, `../browser-qa/SKILL.md`).
- Extend `S/scripts/check-links.mjs` (about 40 lines) to also resolve backticked `*.md` paths in `agents/` and `skills/**/prompts/`, relative to the skill dir. It currently reports "0 broken" while 4 dispatch files are broken.

### P1-1. Guard: on by default, wider coverage, tested and measured
- `S/hooks/hooks.json`: register `guard.mjs` for `PreToolUse` `Bash` by default, with `SUPERSKILL_GUARD=off` as the escape hatch. This is the only safety mechanism gstack exempts from "earn its place".
- `S/hooks/guard.mjs` (+150-250 lines):
  - recurse into `bash|sh|zsh -c "<string>"` and `eval`;
  - treat any `rm -r` outside cwd or scratch as `ask`, with a scratch allowlist (`/tmp`, `/var/tmp`, `node_modules`, `dist`, `build`, `.next`, `.venv`, caches; never `..`);
  - add `find ... -delete|-exec rm`, `rsync --delete`, `shred`, `git checkout -- <path>|.`, `git restore`, `git stash drop|clear`, `git branch -D`, `git push --delete` or `:ref`, `git worktree remove --force`, `filter-branch` and `filter-repo`, `prisma migrate reset`, `dropdb`, `FLUSHALL` and `FLUSHDB`, `DELETE FROM` without `WHERE`, `aws ... rm|delete`, `gcloud ... delete`, `az ... delete`, and `docker system prune` / `rm -f` / `volume rm`;
  - treat a force-push to the remote's *default* branch (from `git symbolic-ref refs/remotes/origin/HEAD`) as deny.
- **New `S/hooks/guard.test.mjs`** (about 150 lines, `node --test`) with must-ask, must-deny and must-allow tables, including every case in the TL;DR.
- **Replay measurement** (`S/evals/guard-replay/run.mjs`, about 100 lines): pull every Bash command from your own `~/.claude/projects/**/*.jsonl` transcripts, run `evaluate()`, hand-label a sample, and publish recall and the false-ask rate with caveats.

### P1-2. PR evidence bound to a SHA
- **New `S/skills/superskill/scripts/check-record.mjs`**, about 200 lines:
  - `run -- <cmd>` executes the command and appends `{cmd, exit, duration, sha: git rev-parse HEAD, tree: git rev-parse HEAD^{tree}, dirty, summary}` to `.superskill/check-record.json`, with best-effort parsing of pass/fail counts for npm, vitest, jest and pytest.
  - `render` emits the Markdown table plus a hidden `<!-- superskill-check-record {json} -->` block.
  - `verify --pr N` checks that the record's `sha` equals the PR head (`gh pr view --json headRefOid`) and drops rows whose tree changed.
- `S/skills/shipping-releases/SKILL.md` steps 1 and 3, plus `templates/pr-body.md`: the check record **must** come from `check-record render`. A hand-typed row is a red flag. Restructure the body to 3 lines (what changed, why, what the reader must do), then `## ` sections. About 60 lines changed.
- `shipping-releases`: make step 1 *run* the review panel (P0-2) instead of assuming it ran. Add idempotency so a re-run never double-bumps, double-tags or double-opens a PR.

### P1-3. Contract enforcement with a Stop hook
- **New `S/hooks/contracts.mjs`** (about 150 lines) plus a `Stop` entry in `hooks.json`. When the transcript shows `code-review` or `shipping-releases` was invoked, require marker lines in the last assistant message:
  - `Readers dispatched: N (...)`, `Second model: <ran|unavailable: why>` and `Verdict:` for review;
  - `Check record: <path> @ <sha>` for ship;
  - `Status: DONE|DONE_WITH_CONCERNS|BLOCKED|NEEDS_CONTEXT` for orchestrated work.
- Block once with the missing item, then fail open. The contract lives in the skill frontmatter (`contract:`), as in gstack.

### P2-1. Template and shared-block generator
- **New `S/scripts/gen-skills.mjs`** (about 200 lines): `SKILL.md.tmpl` plus `{{INCLUDE:evidence-kernel}}`, `{{INCLUDE:status-protocol}}`, `{{INCLUDE:voice}}`, `{{INCLUDE:blocker-gate}}` and `{{INCLUDE:anti-slop-words}}` from `S/skills/superskill/shared/*.md`. Generated files get a header, and `--check` exits 1 on drift. Wire it into `npm test`.
- Migrate the 13 status-protocol copies, the anti-slop list (copywriting, content-and-social, ui-taste) and the evidence gate (code-review, reviewer prompt, reviewer agent) first.
- **Add an evidence kernel and a voice block** (port gstack's five evidence bullets and the bounded closer: `Failed or skipped: / Unverified: / Also changed:`, under 250 words) to the router's Discipline contract and to every implementer and reviewer prompt. About 30 lines of shared text, with high reach.

### P2-2. Context budget
- **New `S/scripts/context-bill.mjs`** (about 100 lines): bytes and estimated tokens for each skill's description and body, plus the router. Check it into `docs/context-bill.md`.
- Split the pack in `.claude-plugin`/`install.sh` into **core** (superskill, product-intake, writing-plans, code-review, verification-before-completion, systematic-debugging, test-driven-development, shipping-releases, browser-qa) and opt-in packs (partner/learning, marketing, backend-deep, frontend-deep).
- Trim the router: the 13.7 KB file is read at the start of every conversation. Move the router table into the description-driven model and keep the operating model under about 5 KB. Measure routing with a 20-prompt routing eval in the P0 harness.

### P2-3. Ethos and honesty
- **New `S/ETHOS.md`** (about 120 lines) with *our* operational versions of: Honest Work ("no self-certification; a report is a claim until re-executed"), Explain the Number (trial counts, intervals, the source read at the current head), Earn Its Place (each part has evidence or a dated test plan; nulls get a "Why null?" cycle; cuts get a write-up), and the shelved-attempt rule.
- `S/README.md`: remove unmeasured claims or label them, and add a "Measured" section once P0-1 lands, with caveats and links to results, **including losses**.

### P2-4. Product and marketing sharpening (cheap, moderate value)
- `S/skills/product-intake/SKILL.md`, about 40 lines:
  - pull the reality-check question ("one paying user, or one person who used it this week without being asked? Name them."), the demand ranking and the banned-phrase list from `references/premise-challenge.md` into the body for M/L;
  - add a required close: **Assignment** (one action, a date, a number) plus a **Kill/Continue line** (a date and a falsifiable test);
  - add a startup versus builder mode switch.
- **New `S/skills/copywriting/references/claim-check.md`**, plus a "claim-check" lens in `code-review/references/lenses.md` (about 60 lines total). Every claim in a copy deck, launch post or README is traced to a PRD line, shipped code or a measured number at the current head. Then a fresh subagent reads the text cold, once, and reports what it thinks is claimed. Make L-work "marketing review" mean this.

### P3. Browser tooling and memory (lowest priority)
- Do not build a browser daemon. In `S/skills/browser-qa/SKILL.md`, standardize on Playwright MCP or Claude in Chrome. Require a per-run dir `.superskill/reports/qa-<ts>/` with `baseline.json` and `screenshots/`, never overwritten. Add a 50-fix hard cap and a `references/worst-case-values.md` (long strings, RTL, emoji, 0/1/10k items, timezones). About 80 lines.
- Before a review, `code-review` queries the Jarvis brain for past `pitfall` notes about the touched modules and passes them to each reader, as gstack's `gstack-learnings-search --type pitfall` does. Write confirmed Criticals back as pitfalls. About 20 lines of prose. Measure it in the P0 harness before keeping it.

---

## The one thing to copy in spirit

gstack's quality bar is not its prose, which we largely already have. It is this loop:

**preregister → masked plain-model arm → real planted bugs → deterministic scorer → paired interval → publish with caveats (including losses) → keep / fix / cut → write up the cut.**

Its own numbers show why the loop matters. Specialist-prompt craft alone barely beat plain reads: one panel reader caught 49% of plants against 53% for one plain read, while the second model and multiple fresh reads moved the needle. Two of its skills lost to a plain prompt and were deleted. Without the loop, we cannot know which of our 47 skills help, which are noise in the context window, and which (security-hardening is the obvious suspect) are worse than asking plainly. Build `S/evals/review-planted/` first. Everything else on this list should be justified or cut by what it says.
