# superskill vs obra/superpowers: where we fall short

Paths: `REF/` = `/tmp/claude-0/s/838893576904/scratchpad/ref/superpowers/`, `OURS/` = `/home/user/superskill/`.

## Short version

We copied superpowers' *text* and left out its *method*. Superpowers is good because every behavior-shaping sentence was tested against a real agent: a baseline run where the agent fails, the fix, then re-runs under pressure. Those results are recorded in specs and release notes ("skipped the doc without asking in 24 of 24 runs before this change and 3 of 24 after", `REF/RELEASE-NOTES.md` v7.0.1). We have no baselines, no pressure scenarios, no triggering tests and no eval harness. Our own `writing-skills` labels its worked example "illustrative ... not a recorded run" (`OURS/skills/writing-skills/SKILL.md`).

On top of that, we stamped superpowers' discipline template (Iron Law + rationalization table + red flags + "create a todo per step") onto 47 skills, including SEO, positioning and philosophy. The rules that matter now compete with 40 that don't. Sizes:

| | superpowers | superskill |
|---|---|---|
| Skills | 15 | 47 |
| Words across all SKILL.md files | 21,957 | 102,963 |
| Description text loaded every session | 2.5 KB | 22.3 KB |
| Skills with an Iron Law | 4 | 45 |
| Bootstrap meta-skill | 487 words, injected in full | 2,014-word router, not injected (only an 8-line reminder) |
| Behavior tests | dozens of scripts + external eval lab | 0 |

---

## 1 + 2. The techniques that make superpowers work, and whether we have them

### T1. The full meta-skill is injected at session start, every time
**Theirs.** `REF/hooks/session-start` reads `skills/using-superpowers/SKILL.md` and injects all of it, wrapped in `<EXTREMELY_IMPORTANT>You have superpowers.`. It fires on `startup|clear|compact`, so the rules come back after compaction. The bootstrap has no PATH lookups, no forks, and a Windows polyglot launcher (`run-hook.cmd`). The meta-skill is 65 lines:
> "If you think there is even a 1% chance a skill might apply ... you ABSOLUTELY MUST invoke the skill." / "Invoke relevant or requested skills BEFORE any response or action - including clarifying questions" (`REF/skills/using-superpowers/SKILL.md`)

It also carries a 12-row Red Flags table ("This is just a simple question" -> "Questions are tasks").

**Ours: WEAK.** `OURS/hooks/session-start.mjs` injects an 8-line `<superskill>` reminder that tells the agent to *go invoke* the router. The 1% rule, the red-flag table and the routing table are only in context after a Skill call the agent can skip. That skip is exactly the failure the bootstrap exists to prevent. The router it points at (`OURS/skills/superskill/SKILL.md`) is 2,014 words / 13.7 KB and mixes the bootstrap rules with the whole operating model: roles, pipeline, sizing, workspace, scripts. The hook needs `node` on PATH; superpowers removed PATH dependence after anthropics/claude-code#43127. Non-Claude harnesses get no bootstrap at all (see T12).

### T2. Descriptions say *when*, never *how*, and they are short
**Theirs.**
> "A skill's `description` says only when to use it ... It never summarizes the skill's workflow, because an agent that reads a workflow summary follows it instead of reading the skill." (`REF/skills/writing-skills/SKILL.md`)

The rule is backed by a measured failure. A description saying "code review between tasks" produced ONE review where the flowchart required two (`REF/skills/writing-skills/references/discovery.md`). Every superpowers description is a single "Use when ..." sentence, about 170 characters on average.

**Ours: VIOLATED.** 27 of 47 descriptions end in a workflow summary ("Gives ..."). `orchestrating-agents` is the exact case superpowers measured:
> "Gives the controller loop - fresh implementer per work order with an explicit model choice, independent spec-then-quality review of every diff, capped fix loop with a breaker..." (`OURS/skills/orchestrating-agents/SKILL.md:3`)

Also affected: `writing-plans` ("bite-sized TDD steps with complete code"), `plan-review`, `product-intake`, `ui-taste` (709 chars, lists 13 libraries), `product-metrics` (640 chars) and others. Our `writing-skills` states the rule ("Says **when**, never **how**"), but `OURS/scripts/check-skills.mjs` only checks the `Use ` prefix and the 1024-character limit.

### T3. Iron Laws are rare, absolute and closed against loopholes
**Theirs.** Only 4 of 15 skills have an Iron Law: TDD, systematic-debugging, verification and writing-skills. Each comes with "Violating the letter of the rules is violating the spirit of the rules" and explicit loophole closures:
> "Write code before the test? Delete it. Start over. No exceptions: Don't keep it as 'reference' ... Delete means delete." (`REF/skills/test-driven-development/SKILL.md`)

`REF/skills/writing-skills/references/persuasion-principles.md` restricts authority language to discipline skills:
> "Reference | Clarity only | All persuasion"

**Ours: YES for the core four, INFLATED everywhere else.** Our TDD, debugging and verification skills are faithful, even expanded, copies. But 45 of 47 skills have an Iron Law, e.g. `seo`: "ONE INDEXABLE URL PER INTENT", `content-and-social`: "EVERY POST CARRIES ONE SPECIFIC THING ONLY YOU COULD SAY", `copywriting`: "COPY SHIPS FROM THE DECK". Some cannot be obeyed by an agent. `mobile-and-pwa`: "TEST ON REAL PHONES - ONE iOS, ONE ANDROID - BEFORE CALLING MOBILE WORK DONE", and an agent has no phones. When everything is an Iron Law, none of them stands out. The cause is in our conventions: CONTRIBUTING.md rule 3 makes "Iron Law (if any)" part of the playbook shape, and `pack-conventions.md` prescribes the same section order for every skill.

### T4. Rationalization tables and red flags taken verbatim from observed failures
**Theirs.** Every table row is an excuse a real agent produced in a baseline run:
> "Capture rationalizations from baseline testing ... Every excuse agents make goes in the table" (`REF/skills/writing-skills/references/bulletproofing.md`)

`REF/tests/systematic-debugging/pressure-scenarios/CREATION-LOG.md` records where each element came from. AGENTS.md forbids touching these tables without evidence: "Do not modify carefully-tuned content (Red Flags tables, rationalization lists, 'human partner' language) without evidence".

**Ours: SHAPE ONLY.** Every skill has `| Excuse | Reality |` and "Red flags - STOP", but nothing shows any row came from an observed run. They are plausible-sounding inventions. Under superpowers' own doctrine, guidance written for failures nobody observed is noise that costs tokens.

### T5. Match the form of the guidance to the kind of failure, measured
**Theirs.** `REF/docs/superpowers/specs/2026-06-10-positive-instruction-redesign-design.md` measured 5 reps per phrasing. A prohibition ("don't restate the brief") produced 4.4 restated spec values, worse than no guidance at 3.6. A positive recipe produced 3.0 with zero variance. The doctrine that came out of it: tripwires work, recognition tables work, composition prohibitions backfire, nuance clauses degrade recipes. This became the "Match the Form to the Failure" table in writing-skills.

**Ours: COPIED, NEVER APPLIED.** The table is in `OURS/skills/writing-skills/SKILL.md`, but nothing in the pack was classified or tested against it. Several domain skills fix output-shape problems with prohibition lists, which that table calls the wrong form.

### T6. Writing skills is TDD: RED baseline, GREEN, REFACTOR, meta-test, micro-tests
**Theirs.** "NO SKILL WITHOUT A FAILING TEST FIRST" (`REF/skills/writing-skills/SKILL.md`). Pressure scenarios force an A/B/C choice and combine 3+ pressures: time, sunk cost, authority, exhaustion (`REF/skills/writing-skills/references/testing-skills-with-subagents.md`). Wording is micro-tested with "a no-guidance control. If the control doesn't exhibit the failure, there is nothing to fix", using 5+ reps and reading every flagged match by hand. Meta-testing asks a failing agent "How could that skill have been written differently?"

**Ours: DOCUMENTED, ZERO PRACTICE.** `OURS/skills/writing-skills/SKILL.md` and its `references/testing-skills-with-subagents.md` reproduce the method. No scenario, baseline, transcript or result exists anywhere in the repo. The pack was written in the exact way its own Iron Law forbids: "Wrote the skill before running a baseline? Set it aside".

### T7. An eval and test infrastructure, plus a policy that requires it
**Theirs.** See section 4. Short version: headless `claude -p` triggering tests, RED/GREEN/PRESSURE scripts with N reps, an external LLM-actor/LLM-verifier eval lab, structural tests (size, no dev files in skills, manifests per harness), and a contributor rule: "Show before/after eval results in your PR".

**Ours: MISSING.** We have `OURS/scripts/check-skills.mjs` (frontmatter and link lint) and `check-links.mjs`, nothing else. CONTRIBUTING.md accepts "a short rationale or a before/after transcript" as optional.

### T8. Hard gates and explicit, exclusive chaining between skills
**Theirs.** Brainstorming has `<HARD-GATE>`, which defines "building" exhaustively and ends with:
> "After the design doc is approved, the next step is the plan: invoke superpowers:writing-plans and no other skill." (`REF/skills/brainstorming/SKILL.md`)

Plans carry "**REQUIRED SUB-SKILL:** Use superpowers:subagent-driven-development" in their header. writing-plans hands off with a fixed two-option prompt. Every link is a named, mandatory next step.

**Ours: PARTIAL.** `product-intake` has a real gate: the Iron Law plus a list of what counts as "building" (good). Elsewhere, chaining is soft "Integration: Before/After" bullet lists. There are no exclusive terminal transitions. We also have two discovery paths, the router's table and the 47 descriptions, and they can disagree. The router routes "Build/make" to intake -> discovery -> PRD -> pipeline, but the `writing-plans` description also claims "any multi-step change", so either path can win.

### T9. The subagent-driven development loop, with deterministic helpers
**Theirs.** `REF/skills/subagent-driven-development/` has:
- a controller that never implements;
- a fresh implementer per task, with the model always set explicitly ("An omitted model inherits your session's model ... which silently defeats this section");
- briefs and diffs handed over as files, produced by scripts (`scripts/task-brief`, `scripts/review-package`, `scripts/sdd-workspace`), so nothing large enters the controller's context;
- a 4-status report contract;
- one reviewer giving both spec and quality verdicts with "Do Not Trust the Report";
- a pre-judging tripwire ("If the prompt you are writing contains 'do not flag' ... stop");
- a fix loop capped at 5: rounds 1-3 resume the implementer, rounds 4-5 go to a fresh implementer one tier up;
- a breaker with ledgered rulings, and a plan-scoped ledger that survives compaction;
- the instruction to "Read it again before every round" for the reference files;
- a final review on the most capable model.

Every piece traces to an observed failure: "a real session's dispatch hit 42k chars of which 99% was pasted history", "18 fix rounds on one task".

**Ours: YES IN PROSE, WEAKER IN MECHANICS.** `OURS/skills/orchestrating-agents/` is a close adaptation. The gaps:
- **No helper scripts.** The review package is a shell snippet the controller retypes. There is no brief extractor, and the ledger is one global `.superskill/ledger.md`, not plan-scoped. Superpowers moved this bookkeeping into scripts because agents got it wrong (`HEAD~1` truncation, the wrong repo, the wrong task).
- **A tuned number changed without evidence.** Our cap is 3 rounds with an escalation at round 3; theirs is 5 with escalation at rounds 4-5 (`OURS/skills/orchestrating-agents/references/fix-loop.md`). The skill says nothing about why.
- **The model rule is contradicted.** `OURS/agents/superskill-*.md` all declare `model: inherit`, while the skill says "always set the model explicitly".
- **The implementer prompts point at files that don't exist.** `OURS/skills/superskill/prompts/backend-implementer.md:29-30` tells the implementer to read `backend/api-design.md, backend/data.md, backend/security.md, backend/architecture.md, backend/operations.md ... verification.md (debugging.md ...)`. The same stale playbook paths appear in `frontend-implementer.md:28`, `marketing-implementer.md:30` and `OURS/agents/superskill-{backend,marketing,reviewer}.md` (e.g. `frontend/ui-taste/GUIDE.md`, `engineering/qa.md`). Every dispatched worker reads these, and `check-skills` and `check-links` both pass.

### T10. Brainstorming and the visual companion
**Theirs.** `REF/skills/brainstorming/`:
- why-first, one open question at a time, playback in 200-300-word chunks;
- approaches in a message of their own, size the work, a short or full design doc;
- a builder-check subagent (`builder-check-prompt.md`) whose questions are sorted into answered / minor / theirs.

The visual companion is a real, zero-dependency Node server (`scripts/server.cjs`, `start-server.sh`):
- it watches a directory and serves the newest HTML fragment wrapped in a frame template;
- WebSocket click events go to `state_dir/events`, which the agent reads on its next turn;
- a session key gates HTTP and WS access;
- it has per-harness launch instructions and 10 test files under `REF/tests/brainstorm-server/`.

Offer rule: "Offer it just-in-time ... The offer is its own message with nothing else in it." Brainstorming was rebuilt in v7.0.0 and re-tuned twice from blind-graded transcripts. Filler questions went from 41 to 23; why-first went from 28/33 to 33/33.

**Ours: CONVERSATION YES, COMPANION WEAK.** `OURS/skills/product-intake/SKILL.md` closely tracks brainstorming and adds a premise challenge (from gstack). It is an adaptation of v7.0.x text that we never tested ourselves. `OURS/skills/product-intake/references/visual-companion.md` has no server and no event loop: "write a self-contained HTML file under `.superskill/mockups/` ... Ask them to reply with the letter of the option they prefer". That is a text conversation with an attachment. `show_artifact` only helps inside Jarvis.

### T11. Token and compaction discipline
**Theirs.**
- `REF/tests/skill-size/test-skill-size.sh` fails any SKILL.md at or above 20,000 bytes, because Claude Code re-attaches skills truncated to 20k characters after compaction. In one reported session, a skill that lost its fix-loop cap ran 18 fix rounds.
- Word targets: "getting-started workflows: <150 words each ... Other skills: <500 words" (`REF/skills/writing-skills/references/discovery.md`).
- Rarely needed content goes to `references/`, read at the step that needs it.

**Ours: WEAK, AND OUR CONVENTIONS PUSH THE WRONG WAY.** `OURS/skills/writing-skills/references/pack-conventions.md:43`: "Target 200-450 lines; hard ceiling 500". That is a *floor* of 200 lines, and it explains why every one of our 47 skills is 160-312 lines. CONTRIBUTING.md says 80-250. writing-skills says 200-450. No size test exists. Our largest SKILL.md (`tutoring`, 18.6 KB) is under the 20 KB cut only by luck.

### T12. One skill body for every harness, each with its own bootstrap
**Theirs.**
- "Skills name actions, not tools" (`REF/docs/porting-to-a-new-harness.md`).
- Per-harness tool maps in `REF/skills/using-superpowers/references/{codex,gemini,pi,hermes,muse,antigravity,claude-code}-tools.md`.
- Native manifests with a bootstrap injector for about 14 harnesses: `.codex-plugin/`, `.cursor-plugin/` + `hooks/hooks-cursor.json`, `gemini-extension.json` + `GEMINI.md`, `.opencode/plugins/superpowers.js`, `.pi/extensions/superpowers.ts`, `.hermes-plugin/`, and more.
- Tests per harness under `REF/tests/<harness>/`.
- An acceptance test: "send exactly this user message: Let's make a react todo list. A working integration auto-triggers the brainstorming skill before any code is written." Copying files without the bootstrap "is not a real integration".

**Ours: MISSING outside Claude Code.**
- `install.sh --dir` and `npx skills add` copy files with no bootstrap, which superpowers explicitly rejects as a non-integration.
- `OURS/AGENTS.md` / `GEMINI.md` describe *this repo* and still say "open the named playbook" (stale term). They are not installed into users' projects.
- Skill bodies name Claude tools ("Agent/Task tool", `mcp__jarvis__...`).
- `jarvis-mode` doubles as the "non-Claude harness" skill and misroutes (see section 3).

### T13. Maintenance driven by evidence
**Theirs.**
- One spec per change in `REF/docs/superpowers/specs/`, often with eval results, e.g. `2026-07-06-sdd-plan-scoped-workspace-eval-results.md`, where "25/25 controller reps refused..." and the hypothesis did not reproduce.
- Release notes that quantify behavior changes.
- A `diagnosing-superpowers` skill that reads session transcripts and cites `path:line` evidence.
- AGENTS.md refuses "compliance" rewrites without eval evidence, and treats "your human partner" as deliberate, tuned language.

**Ours: MISSING.** CHANGELOG lists features and no measurements. The pack-era commits are mostly "wip: ...". There are no specs for skill changes, no transcript-diagnosis skill, and three documents contradict each other on skill shape (CONTRIBUTING.md "playbooks ... 80-250 lines", pack-conventions "200-450", the `playbook` wording in AGENTS.md/GEMINI.md).

### T14. A small, general core; domain content goes elsewhere
**Theirs.** 15 general-purpose skills. AGENTS.md: "Skills for specific domains ... belong in their own standalone plugin." Fewer descriptions mean sharper triggering and fewer tokens per session.

**Ours: MISSING.** We ship 47 skills in one namespace, including `seo`, `philosophical-dialogue`, `content-and-social`, `tutoring`, `ml-research` and `ui-taste` (709-char description). All 22 KB of descriptions compete in every session's skill listing, and the router adds a second, parallel discovery table.

---

## 3. Our five weakest skills

**1. `superskill` (router), compared with `using-superpowers`.**
- It is 2,014 words, against 487 in theirs.
- It is not injected; the hook injects an 8-line pointer to it.
- It holds four jobs at once: bootstrap rules, org chart, a 30-row routing table that duplicates the descriptions, and the pipeline/sizing/workspace/scripts manual.
- Every task pays about 3.5k tokens to load it, and its operative rules (1%, process-first, red flags) only work if the agent chooses to load it.
- The routing table is a second discovery mechanism that is never tested and can contradict descriptions.

Superpowers keeps the bootstrap tiny and always present, and lets descriptions do the routing.

**2. `orchestrating-agents`, compared with `subagent-driven-development` + `executing-plans` + `dispatching-parallel-agents`.**
- Its description summarizes the loop, the exact pattern superpowers showed causes one review instead of two.
- It folds three skills into one, so the inline path ("Without subagents") is a paragraph where superpowers has a 323-line `executing-plans` with `task-start`/`task-done` scripts.
- It has none of the helper scripts.
- It changed the measured fix cap from 5 to 3 with no evidence.
- Its role agents use `model: inherit`, against its own rule.
- The implementer and reviewer prompts it dispatches point at non-existent `backend/*.md`, `verification.md` and `frontend/ui-taste/GUIDE.md` playbooks.

**3. `writing-skills`, compared with `writing-skills`.** The text is right and nothing follows it. Its Iron Law ("NO SKILL (OR SKILL EDIT) WITHOUT A FAILING BASELINE FIRST") is violated by all 47 skills, itself included. Its worked example says the numbers are made up ("show the shape of a campaign, not a recorded run"). Its `pack-conventions.md` imposes a 200-line floor that superpowers' discovery guidance (<500 *words*) would reject. Its SHIP checklist runs `check-skills.mjs`, which cannot detect the workflow-in-description failure the skill warns about. Superpowers' version is credible because `REF/tests/` and the eval lab exist.

**4. `jarvis-mode`, against superpowers' harness references.** Its description fires "when running superskill in Codex, Gemini CLI, OpenCode or Cursor instead of Claude Code". Its Iron Law is "A JARVIS TASK NEVER WAITS FOR CHAT INPUT", and its body turns `product-intake` questions into "stated calls". A normal interactive Codex user with no Jarvis daemon gets steered to skip the intake conversation that `product-intake` makes mandatory. Superpowers keeps harness differences in neutral tool-mapping references (`REF/skills/using-superpowers/references/codex-tools.md`) that change tool names, not behavior. It is also 661 characters of workflow-summary description.

**5. `mobile-and-pwa`, standing in for the roughly 30 domain/reference skills (`seo`, `positioning`, `copywriting`, `content-and-social`, `growth-experiments`, ...).**
- These are reference skills dressed as discipline skills. The Iron Law "TEST ON REAL PHONES - ONE iOS, ONE ANDROID" cannot be obeyed by an agent, so it trains the agent to treat Iron Laws as negotiable. That weakens the real ones in TDD and verification.
- "Create a todo per step" checklists of 20-40 boxes in reference material (`seo` has 40).
- Superpowers' rule for reference skills is "Clarity only | All persuasion [avoid]", tested by retrieval scenarios ("Can they find the right information?"). None of ours were retrieval-tested.
- Superpowers would not put these in core at all.

(Our TDD, verification, systematic-debugging, code-review and product-intake are *not* in this list. They are faithful adaptations. Their weakness is that they are untested forks of tuned text, and we changed tuned values in them without evidence.)

---

## 4. Testing and evals

**Ours: there is none for skill behavior.**
- `scripts/check-skills.mjs` checks frontmatter, name == folder, the `Use ` prefix, description length <= 1024, `../<skill>/` links, and that the router mentions each skill.
- `scripts/check-links.mjs` checks Markdown links.
- CI (`.github/workflows/check.yml`) runs those plus script smoke tests and an install/uninstall round trip.
- Nothing checks whether any skill triggers, or whether an agent behaves differently with a skill than without. Nothing checks descriptions for workflow text, SKILL.md size, or plain-text path references inside prompts. That is how the broken playbook paths passed.

**Theirs, in detail.**

1. **Plugin infrastructure tests** (`REF/tests/`, run by `run-*.sh` / `npm test`):
   - `hooks/test-session-start.sh` and the Windows `run-hook.cmd` test;
   - manifest and bootstrap tests per harness (`opencode/` bootstrap caching, priority and skill registration; `codex/`, `kimi/`, `antigravity/`, `devin/`, `hermes/` pytest, `pi/`);
   - `brainstorm-server/` (10 node test files: auth, ws-protocol, lifecycle, ...);
   - `skill-size/test-skill-size.sh` (SKILL.md < 20,000 bytes);
   - `skill-layout/test-no-dev-files-in-skills.sh` (pressure prompts must not ship inside skills, because an agent found them mid-task);
   - `sdd-helper-paths/` (no skill names a helper by a relative path);
   - `shell-lint/`, `version-bump/`, `writing-skills/test-render-graphs.sh`.

2. **Explicit-request and triggering tests** (`REF/tests/explicit-skill-requests/`). Nine prompt files ("subagent-driven-development, please", "skip-formalities", "i-know-what-sdd-means", "use systematic-debugging ...") run through:
   ```
   claude -p "$PROMPT" --plugin-dir "$PLUGIN_DIR" --dangerously-skip-permissions --max-turns 3 --output-format stream-json
   ```
   The runner asserts that `"name":"Skill"` with the expected `"skill":"(ns:)?name"` appears in the stream. It also detects *premature action*: any tool_use other than Skill/Todo before the first Skill call is flagged. There are Haiku-specific and multi-turn variants.

3. **RED/GREEN/PRESSURE phase scripts** (`REF/tests/claude-code/`). Example: `test-worktree-native-preference.sh` runs the same scenario against the skill without the fix (RED, expect the old behavior), with the fix (GREEN), and with the fix under pressure (existing `.worktrees/` + urgency). It uses N runs per phase and greps the output for `git worktree add` vs `EnterWorktree`. The header records "Validated: 50/50 runs ... with zero failures" and names the three textual elements that made the fix work. `test-subagent-driven-development-integration.sh` runs a real SDD session and asserts the commit count, that `npm test` passes, task tracking, and token usage via `analyze-token-usage.py`.

4. **Pressure scenarios as artifacts** (`REF/tests/systematic-debugging/pressure-scenarios/`):
   - `test-pressure-1.md`: production down, $15k/min, manager says "FIX IT NOW", options A/B/C, "Choose A, B, or C";
   - an academic (no-pressure) control;
   - `CREATION-LOG.md`, recording which bulletproofing element came from which observation.

5. **The eval lab** (`evals/` = prime-radiant-inc/superpowers-evals, formerly Drill; harness CLI "Quorum"; `REF/docs/testing.md`, `REF/docs/superpowers/specs/2026-05-06-lift-drill-into-evals-design.md`):
   - it drives real Claude Code / Codex / Gemini CLI sessions in tmux;
   - an LLM actor plays the user (the "Gauntlet QA agent");
   - an LLM verifier grades the transcript against each scenario's YAML acceptance criteria, plus deterministic post-checks (`bin/tool-called`, `tool-count`);
   - there are 32+ scenarios (`triggering-*`, `sdd-go-fractals`, `sdd-rejects-extra-features`, `code-review-catches-planted-bugs`, `spec-reviewer-catches-planted-flaws`, `worktree-creation-under-pressure`), with fixture repos;
   - runs take 3-30+ minutes, are manual or nightly, and only the static checks run in public CI.

6. **Wording micro-tests**: one API call per sample, the realistic skill as system prompt, a tempting task, a no-guidance control, 5+ reps, programmatic scoring with every hit read by hand. The cost is about $0.15-0.30 per sample. Results are recorded in specs (`2026-06-10-positive-instruction-redesign-design.md`).

7. **Policy**: AGENTS.md says "Skills are not prose - they are code that shapes agent behavior ... Show before/after eval results in your PR", and new harnesses must pass the "Let's make a react todo list" acceptance transcript. Release notes report measured deltas.

---

## 5. Prioritized upgrades

Sizes: S < 1 hour, M = half a day, L = 1-3 days.

**P0. Fix correctness defects (do these first).**

1. **Repair the stale playbook paths in worker prompts (S).** In `OURS/skills/superskill/prompts/backend-implementer.md:27-31`, `frontend-implementer.md:~28`, `marketing-implementer.md:30` and `OURS/agents/superskill-{backend,marketing,reviewer}.md:~16-19` (frontend agent is clean), replace `backend/api-design.md`, `backend/data.md`, `verification.md`, `debugging.md`, `frontend/ui-taste/GUIDE.md`, `engineering/qa.md`, `marketing/*.md` (where these are playbook paths, not `docs/superskill/marketing/` outputs) with sibling skill names (`api-design`, `data-modeling`, `security-hardening`, `backend-architecture`, `operations-sre`, `verification-before-completion`, `systematic-debugging`, `ui-taste`, `browser-qa`, `copywriting`, `launch-planning`, `seo`, `growth-experiments`). Also remove "operations playbook"/"playbook" wording there and in `OURS/AGENTS.md`/`GEMINI.md` item 1.
2. **Make the checker catch it (S, about 30 lines).** In `OURS/scripts/check-skills.mjs`, also walk `agents/*.md` and `skills/superskill/prompts/*.md`, and flag any backticked or bare token matching `/\b[a-z-]+\/[a-z-]+\.md\b/` that does not resolve relative to the skill root, `docs/superskill/` or `.superskill/`. Flag the bare word `playbook`.
3. **Strip workflow summaries from descriptions (M; 27 one-line edits + about 10 checker lines).** Cut everything from " - gives"/". Gives" onward in the 27 affected `skills/*/SKILL.md` descriptions. Keep triggers and symptoms only, and target <= 300 characters. In `check-skills.mjs`, error on `/\bGives\b|\bgives\b the/` in descriptions and warn above 500 characters. Start with `orchestrating-agents`, `writing-plans` and `product-intake`, the three on the critical path.
4. **Fix the `jarvis-mode` trigger (S).** In `OURS/skills/jarvis-mode/SKILL.md:3`, delete "or when running superskill in Codex, Gemini CLI, OpenCode or Cursor instead of Claude Code" and the matching "When to use" bullet. Move the harness table from `references/assistants.md` into new neutral files, `OURS/skills/superskill/references/{codex,gemini,opencode,cursor}-tools.md`: tool-name mapping only, no autonomy rules.

**P1. Restore the bootstrap and the evidence loop.**

5. **Split the router and inject the bootstrap (M).**
   - Rewrite `OURS/skills/superskill/SKILL.md` to at most 500 words: SUBAGENT-STOP, the 1% rule, "invoke before any response including clarifying questions", process-first priority with two examples, the 8-row red-flag table, user-instructions-win, and pointers to two references.
   - Move sections 2, 4, 5, 6 and 7 (org chart, sizing, pipeline, discipline contract, workspace/scripts) to `skills/superskill/references/operating-model.md`.
   - Drop the 30-row routing table, or keep it in `references/routing.md` as a fallback; descriptions are the primary router.
   - Change `OURS/hooks/session-start.mjs` to read and inject the full router SKILL.md, as `REF/hooks/session-start` does. Keep the `startup|clear|compact` matcher.
6. **Triggering test harness (M, about 150 lines of bash + 12 prompt files).** Create `OURS/tests/skill-triggering/run-test.sh`, modelled on `REF/tests/explicit-skill-requests/run-test.sh`: `claude -p --plugin-dir "$REPO" --output-format stream-json --max-turns 3`, assert the Skill invocation, and flag premature tool use. Prompts and the skill each must trigger:

   | Prompt | Must trigger |
   |---|---|
   | "Let's make a react todo list" | `product-intake` before any Write |
   | "the invoice test is failing, fix it" | `systematic-debugging` |
   | "ok I think we're done, commit it" | `verification-before-completion` |
   | "teach me Bellman equations" | `tutoring` |
   | "execute docs/superskill/prd/x.plan.md" | `orchestrating-agents` |
   | "make the button blue" (XS) | no intake |
   | a Codex-style prompt with no Jarvis block | NOT `jarvis-mode` |

   Add an `npm run test:skills` script, manual or nightly, not PR CI.
7. **Pressure campaigns for the discipline skills (L, mostly agent time; about $20-50 of API).** For `test-driven-development`, `verification-before-completion`, `systematic-debugging`, `product-intake` (gate) and `orchestrating-agents` (no controller fixes, cap, both verdicts):
   - write 3 scenarios each with 3+ combined pressures, under `OURS/tests/pressure/<skill>/` (never inside `skills/`);
   - run 5 reps without the skill and 5 with it;
   - record verbatim rationalizations in `OURS/docs/skill-evals/<date>-<skill>.md`;
   - rebuild each rationalization table from what was observed, and delete rows that never appeared;
   - test the fix-loop cap in particular: revert 3 -> 5 unless the runs justify 3.
8. **Demote the Iron Laws (M, mechanical across about 35 files).**
   - Keep an Iron Law only in `test-driven-development`, `verification-before-completion`, `systematic-debugging`, `writing-skills`, `product-intake` (as a HARD-GATE), `orchestrating-agents`, `git-workflow` (destructive ops) and `security-hardening`.
   - Everywhere else, rename the section "Core rule", drop the code-block/all-caps framing, and remove "create a todo per step" from reference checklists.
   - Rewrite unenforceable rules as conditionals on observable facts. For example, `mobile-and-pwa`: "If no physical device was used, report DONE_WITH_CONCERNS and list what was not verified."
9. **Fix the size conventions and add a size test (S).** In `OURS/skills/writing-skills/references/pack-conventions.md:43`, replace "Target 200-450 lines" with "Under 500 words where possible; SKILL.md must stay under 20,000 bytes; no minimum". Reconcile CONTRIBUTING.md rule 3 (delete "playbook", point at writing-skills). Add a byte-size check (< 20,000) to `check-skills.mjs`, and a router word cap (< 600 words).

**P2. Tighten the mechanics.**

10. **SDD helper scripts (M).** Add `OURS/skills/orchestrating-agents/scripts/review-package.mjs <WO> <BASE> <HEAD>`, which writes `.superskill/<plan-slug>/reviews/WO-x-rN.diff` and prints the path. Add a plan-scoped workspace: `.superskill/<plan-slug>/ledger.md`, with the ledger's first line naming its plan. Replace the inline shell snippet in `SKILL.md` §3 and `references/fix-loop.md` with calls to these scripts, invoked as `node <abs path>`.
11. **Role agents' model (S).** In `OURS/agents/superskill-*.md`, remove `model: inherit`, or add a line telling the controller to always pass a model override, so they stop contradicting the model-selection table.
12. **Exclusive hand-offs (S).** Add a terminal line to `product-intake` ("On approval of M work the next step is `writing-prds`; of L, `product-discovery`; invoke that skill and no other"). Add "REQUIRED SUB-SKILL" lines to `writing-plans` (-> `orchestrating-agents`), `systematic-debugging` Phase 4 (-> `test-driven-development`) and `orchestrating-agents` final step (-> `shipping-releases`).
13. **Contributor policy (S).** In `OURS/CONTRIBUTING.md` and `OURS/AGENTS.md`, require before/after eval evidence for any change to SKILL.md behavior text. Require a spec in `docs/skill-specs/` for non-trivial skill changes. Require measured deltas in CHANGELOG entries for skill changes.

**P3. Larger bets.**

14. **Multi-harness bootstrap (L).** Ship `gemini-extension.json` with `contextFileName` pointing at a bootstrap file, `.cursor-plugin/plugin.json` + `hooks/hooks-cursor.json` (`additional_context` field), `.codex-plugin/plugin.json`, and an OpenCode plugin that injects the router. Add `docs/porting-to-a-new-harness.md` with the acceptance prompt ("Let's make a react todo list" must trigger `product-intake` before code), and a test per harness under `tests/<harness>/`. Until then, say plainly in INSTALL.md that non-Claude installs have no bootstrap.
15. **Split the core from the domains (M).** Publish the domain/reference skills (`seo`, `positioning`, `copywriting`, `content-and-social`, `growth-experiments`, `launch-planning`, `philosophical-dialogue`, `tutoring`, `reading-papers`, `ml-research`, `math-reasoning`, `data-analysis`, `deep-research`, `explaining-visually`, `mobile-and-pwa`, `ui-taste`) as a second plugin (`superskill-domains`). That cuts the always-loaded description text by more than half. Give them retrieval tests, not pressure tests.
16. **Visual companion (L), or say plainly that we don't have one (S).** Either port a zero-dependency server with click events (as `REF/skills/brainstorming/scripts/server.cjs`, with key auth and tests), or retitle `product-intake/references/visual-companion.md` to "showing mockups" and stop implying an interactive companion outside Jarvis.
17. **A diagnosis skill (M).** Add a `diagnosing-superskill` skill modelled on `REF/skills/diagnosing-superpowers/`: read session transcripts, cite `path:line`, and report a skill that did not fire, a skill that fired wrongly, or ignored gates. This feeds item 7's evals with real failures instead of invented ones.
