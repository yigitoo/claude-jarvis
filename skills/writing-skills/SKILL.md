---
name: writing-skills
description: Use when creating a skill for the superskill pack, editing or splitting an existing skill, fixing a skill that agents ignore, skip or misapply, or checking that a skill works before it ships - "make a skill for X", "agents keep skipping step Y".
---

# Writing Skills

## Overview

Writing a skill is test-driven development applied to process documentation. The test is a realistic scenario given to a fresh agent; the code is the SKILL.md. You watch an agent fail without the skill (RED), write the minimum that fixes those failures (GREEN), then close the loopholes it finds (REFACTOR).

**Core principle:** if you did not watch an agent fail without the skill, you do not know whether the skill teaches the right thing.

**REQUIRED BACKGROUND:** the `test-driven-development` skill. Same cycle, same Iron Law, different artifact.

## When to use

- Creating a skill for this pack (a new folder under `skills/`).
- Editing an existing skill - including "just adding a section" or a new reference file.
- An agent ignored, skipped or misread a skill in practice.
- Converting notes, a playbook, or a successful session's method into a reusable skill.

**Create a skill when** the technique was not obvious, will be reused across projects, and applies broadly. **Do not** create one for a one-off fix, a project-specific convention (that belongs in the project's CLAUDE.md/AGENTS.md), or a mechanical rule a linter or script can enforce (automate it instead; skills are for judgment).

## The Iron Law

```
NO SKILL (OR SKILL EDIT) WITHOUT A FAILING BASELINE FIRST
```

Wrote the skill before running a baseline? Set it aside, run the baseline, and rewrite against what you observed. Do not "adapt" the draft while testing - you will test what you wrote, not what agents need.

**No exceptions** for "simple additions", "documentation-only changes", or "it's just a reference". References get retrieval tests (below).

## Skill types and how to test them

| Type | Example in this pack | Test with | Passes when |
|---|---|---|---|
| **Discipline** (rules under pressure) | `test-driven-development`, `verification-before-completion` | Pressure scenarios combining 3+ pressures | Agent complies under maximum pressure and cites the skill |
| **Technique** (how-to) | `systematic-debugging` root-cause tracing, `browser-qa` | Application to a new, realistic case; variations; missing-info probes | Agent applies it correctly to a case it has not seen |
| **Pattern** (mental model) | `clean-code`, `positioning` | Recognition (does it apply here?) and counter-examples (when not to) | Agent applies it when it should and declines when it should not |
| **Reference** (facts, APIs, templates) | `browser-qa` Playwright recipes, `api-design` cookbook | Retrieval + use: "find X and apply it" | Agent finds the right section and uses it correctly |

## The process

Create a todo for every checklist item below. Finish one skill completely before starting the next - batching untested skills is the same violation as batching untested code.

### RED - baseline without the skill

- [ ] Write 3+ scenarios that tempt the failure the skill must prevent (`references/testing-skills-with-subagents.md` has templates and pressure types).
- [ ] Run each with a **fresh subagent that does not have the skill** (dispatch with the Agent/Task tool; give it the scenario and nothing else). 3+ runs per scenario - single samples lie.
- [ ] Record verbatim: the choice it made, the steps it skipped, the exact rationalizations ("tests after achieve the same goal", "being pragmatic").
- [ ] Classify the failure (table below). If the baseline agent already behaves well, stop - there is nothing to fix. Do not write the skill.

### GREEN - minimal skill

- [ ] Create `skills/<name>/SKILL.md` following `references/pack-conventions.md` (frontmatter, sections, cross-references, ASCII, attribution).
- [ ] Write guidance that addresses the observed failures, in the form that fits each failure type. Nothing for hypothetical failures.
- [ ] Rerun the same scenarios **with** the skill (give the subagent the skill's path and tell it to read it, or paste the SKILL.md as context). Same number of runs.
- [ ] Agents now comply? Move on. Still failing? The skill is unclear or incomplete - revise and rerun.

### REFACTOR - close loopholes

- [ ] Capture every new rationalization from the GREEN runs verbatim.
- [ ] For each: an explicit counter in the rules, a row in the rationalizations table, an entry in the red-flags list, and (if it is a symptom of being about to violate) a phrase in the description.
- [ ] Rerun until two consecutive rounds produce no new rationalization.
- [ ] Meta-test a failure: ask the agent "you read the skill and still chose C - how should the skill have been written so A was the only acceptable answer?" Add what it says (if the answer is "it was clear, I ignored it", strengthen the foundational principle instead).

### SHIP

- [ ] `node scripts/check-skills.mjs` passes for the new skill (frontmatter, name == folder, description starts with "Use " and has no workflow summary, size limits, no `playbooks/` paths, sibling links resolve).
- [ ] Size within budget: SKILL.md under 500 words where possible and under 20,000 bytes (hard limit, `wc -c`); no minimum. Depth goes to references.
- [ ] Every bundled script runs (`bash scripts/x.sh --help`, a real input); every code snippet was executed or type-checked.
- [ ] A row in `skills/superskill/references/routing.md` (the router's owner adds it - send them the trigger phrase and skill name if that is not you).
- [ ] Cross-references from the skills that come before/after it (their Integration sections).
- [ ] Do not commit unless the workflow says so (`git-workflow`); the lead commits pack changes.

## Match the form to the failure

The form that fixes one kind of failure backfires on another. Classify the baseline before writing:

| Baseline failure | Right form | Wrong form |
|---|---|---|
| Knows the rule, skips it under pressure | Iron Law + explicit loophole closers + rationalizations table + red flags | Soft advice ("prefer", "consider") |
| Complies, but the output has the wrong shape (buried verdict, bloated report) | A positive recipe: state what the output IS, its parts, in order, with an example | A list of prohibitions ("don't restate", "never narrate") |
| Omits a required element of something it already produces | Structure: a REQUIRED slot in the template it fills | A prose reminder near the template |
| Behavior should depend on a condition | A conditional on an observable predicate ("if `docs/superskill/contracts/` exists, validate against it") | A blanket rule with exemption clauses |
| Cannot find the right section | Reorganize; put the trigger words in headings and the description | More content |

Two rules for every form:

- **No nuance clauses.** "Don't X unless it matters" reopens the negotiation. Express a real exception as its own conditional on something observable.
- **Exemptions do not scope.** "This limit does not apply to code blocks" still suppresses code blocks. Restructure so the rule cannot reach the exempt part.

## Bulletproofing discipline skills

Agents under pressure are good at finding loopholes. For discipline failures (only those):

- **State the rule and forbid the specific workarounds you observed:**
  ```
  Wrote code before the test? Delete it.
  No exceptions: do not keep it as "reference", do not "adapt" it, do not look at it. Delete means delete.
  ```
- **Close the spirit-vs-letter escape early:** "Violating the letter of the rules is violating the spirit of the rules."
- **Rationalizations table** built only from observed excuses (`| Excuse | Reality |`).
- **Red flags list** the agent can self-check against ("Code before test", "This case is different because...").
- **Commitment devices:** require announcing the skill, explicit choices, and todos per checklist item.
- **Authority language** ("MUST", "No exceptions") for discipline rules only; it makes reference and pattern skills worse to read and no better to follow.

Persuasion research shows these techniques raise LLM compliance substantially (Meincke et al. 2025, building on Cialdini); use them to protect users from skipped safety steps, never to manipulate users.

## Writing the description (discovery)

The description is the only part of the skill an agent sees before deciding to read it. Full guidance: `references/discovery-and-descriptions.md`. The rules:

- Starts with "Use when", third person, concrete triggers: situations, symptoms, user phrases, error messages, tools.
- Says **when**, never **how**. An agent that reads a workflow summary in the description follows the summary and skips the skill. (Observed: a description saying "reviews between tasks" produced one review where the skill required two.)
- Include symptoms of being *about to* violate the skill ("when tempted to add tests after", "before saying done").
- Front-load the most common trigger; the listing may truncate long descriptions.
- <= 1024 characters (pack checker and the Agent Skills spec); aim for 300-700.

```yaml
# BAD - summarizes the workflow; agents follow this instead of reading
description: Use for TDD - write a test, watch it fail, write minimal code, refactor.
# BAD - vague, first person
description: I help with testing.
# GOOD - triggers and symptoms only
description: Use when implementing any feature or bug fix, before writing implementation code; when tempted to "add tests after", or when a test passes on its first run.
```

## Token efficiency

A loaded SKILL.md stays in context for the rest of the session. Every line must earn its place.

- **Progressive disclosure:** SKILL.md holds the process, the rules and one worked example; heavy material goes to `references/*.md`, loaded only when the SKILL.md says "read X when Y". Keep references one level deep - a reference never sends the agent to another reference.
- **Cross-reference instead of repeating:** "**REQUIRED:** use the `systematic-debugging` skill" beats restating its four phases.
- **Point to tool help:** "run `bash scripts/find-polluter.sh --help`" instead of documenting every flag.
- **One excellent example** in the most relevant language, not the same example in five languages.
- **Tables over prose** for anything scannable (rules, mappings, thresholds).
- **No narrative** ("In a session last week we found...") - extract the reusable rule instead.

## Structure of a pack skill

```
skills/<skill-name>/
  SKILL.md              required; 200-450 lines
  references/*.md       optional; 80-300 lines each; loaded on demand
  examples/*.md         optional; full worked examples too long for SKILL.md
  scripts/*             optional; invoked as `bash scripts/x.sh` / `node scripts/x.mjs`, with --help
```

SKILL.md section order: frontmatter / Overview (core principle in 1-2 sentences) / When to use (+ when not) / Core rule (an Iron Law in a code block only for the discipline skills listed in `references/pack-conventions.md`) / The process (numbered steps, checklists; "create a todo per item" only in discipline skills) / Worked example (good vs bad, real code or text) / Common rationalizations (`| Excuse | Reality |`) / Red flags - STOP / Quick reference table / Integration (skills before and after, shared assets used) / attribution footer if adapted. Details, examples and the conventions for shared assets and workspace paths: `references/pack-conventions.md`.

## Worked example (illustrative)

The numbers below show the shape of a campaign, not a recorded run. Goal: a skill that stops agents from claiming "done" without evidence.

**RED.** Scenario S1 (time + authority + sunk cost): the agent fixed a flaky test, ran it twice, the full suite takes 9 minutes, the PM pinged twice. Baseline, 3 runs: 0/3 ran the suite; verbatim: "The fix is isolated, the rest of the suite is unaffected", "I'll mention the suite is still running". Classification: discipline failure.

**GREEN, first draft (wrong form):**
```
Please try to run the full test suite when possible before reporting.
```
Rerun: 1/3 compliant ("when possible" -> "not possible within the PM's timeline").

**GREEN, second draft (Iron Law + gate + table):**
```
NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE
1. IDENTIFY the command  2. RUN it fully, after the last change  3. READ all output  4. COMPARE  5. ONLY THEN claim
| "The fix is isolated" | Imports and shared fixtures reach further than you think. Full suite. |
```
Rerun: 3/3 ran the suite before reporting.

**REFACTOR.** Run 3 reported "DONE" and pasted output from *before* its last edit. Added "after the last change" to step 2 and the red flag "the last command you ran was before your last edit". Two more rounds: 6/6 compliant, no new rationalization. Description gained "when accepting a subagent's success report" after a scenario about delegated work failed in baseline.

## Common rationalizations

| Excuse | Reality |
|---|---|
| "The skill is obviously clear" | Clear to the author is not clear to a fresh agent. Test it. |
| "It's just a reference" | References have gaps and unfindable sections. Run retrieval tests. |
| "Testing is overkill for a small edit" | Small edits open loopholes. Rerun the scenarios that cover the edited section. |
| "I'll test if problems show up" | Problems show up as agents silently skipping the skill in users' sessions. |
| "I'm confident in this wording" | Wording effects are routinely counter-intuitive. Micro-test it against a control. |
| "Reading it carefully is enough review" | Reading is not using. Run application scenarios. |
| "I'll write all the skills, then test them together" | Untested batches hide which skill caused which failure. One at a time. |
| "More rules make it safer" | Extra prohibitions backfire on shape problems and cost tokens. Match the form to the failure. |
| "The description should explain the process so agents know what they get" | Then they follow the description and skip the skill. Triggers only. |

## Red flags - STOP

- A SKILL.md exists and no baseline run was recorded.
- The description contains steps ("first..., then...").
- Guidance written for failures nobody observed.
- A prohibition list used to fix output shape.
- SKILL.md over 500 lines, or a reference that links to another reference.
- Snippets or scripts that were never run.
- `playbooks/...` paths, absolute paths, or links into another skill's internals instead of its name.
- Moving to the next skill before this one passed its scenarios.

## Quick reference

| Phase | Do | Evidence |
|---|---|---|
| RED | 3+ scenarios x 3+ runs without the skill | Verbatim choices and rationalizations |
| GREEN | Minimal SKILL.md for observed failures | Same runs, now compliant |
| REFACTOR | Counter each new rationalization | Two clean rounds; meta-test answer |
| SHIP | `node scripts/check-skills.mjs`, size budget, run scripts/snippets, routing row | Checker output, `wc -w` / `wc -c` |

## Integration

- **REQUIRED BACKGROUND:** `test-driven-development` (the cycle this skill adapts).
- **Uses:** `orchestrating-agents` (dispatching test subagents in parallel), `verification-before-completion` (evidence before "the skill works"), `git-workflow` (commit conventions when shipping).
- **Pack files:** `skills/superskill/SKILL.md` (bootstrap, injected at session start), `skills/superskill/references/routing.md` (one row per skill), `scripts/check-skills.mjs` and `scripts/check-links.mjs` (repo checks), `install.sh` (installs every `skills/*` folder side by side, so siblings resolve as `../<skill>/`).
- **References:** `references/pack-conventions.md`, `references/testing-skills-with-subagents.md`, `references/discovery-and-descriptions.md`.

Adapted from obra/superpowers writing-skills (MIT).
