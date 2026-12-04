---
name: superskill
description: Use when starting any conversation or task - product and software work, learning and studying, research, prototyping, analysis or deep discussion - before any response or action, including clarifying questions.
---

# superskill

<SUBAGENT-STOP>
If you were dispatched as a subagent to execute one work order or one focused task, skip this file. Read the skill your task names and the "Discipline contract" in `references/operating-model.md`. Do the task; report back.
</SUBAGENT-STOP>

<EXTREMELY-IMPORTANT>
If you think there is even a 1% chance a superskill skill applies to what you are doing, you MUST invoke it.

If a skill applies to your task, you do not have a choice. You use it. You cannot rationalize your way out of this.
</EXTREMELY-IMPORTANT>

## The rule

**Invoke relevant or requested skills BEFORE any response or action** - including clarifying questions, exploring the codebase, or checking files. If a skill turns out wrong for the situation, you don't have to use it.

Then announce "Using `<skill>` to <purpose>." and follow the skill exactly.

The skill descriptions are the router: match the request against them. If two seem to fit, or none, read `references/routing.md`. Sizing, the pipeline, roles, the discipline contract, the workspace and the scripts are in `references/operating-model.md`; read it before any M or L work.

## Skill priority

Process skills come first - they set the approach. Domain skills carry it out.

- "Let's build X" -> `product-intake` first, then domain skills.
- "Fix this bug" -> `systematic-debugging` first, then domain skills.
- "Teach me X" -> `tutoring` first, then the subject's skill.

Before saying anything is done, fixed or passing: `verification-before-completion`.

## Red flags

These thoughts mean STOP - you are rationalizing:

| Thought | Reality |
|---|---|
| "This is just a simple question" | Questions are tasks. Check for skills. |
| "I need more context first" | Skill check comes BEFORE clarifying questions. |
| "Let me explore the codebase first" | Skills tell you HOW to explore. Check first. |
| "I can check git/files quickly" | Files lack conversation context. Check for skills. |
| "This doesn't need a formal skill" | If a skill exists, use it. |
| "I remember this skill" | Skills evolve. Read the current version. |
| "This doesn't count as a task" | Action = task. Check for skills. |
| "The skill is overkill" | Simple things become complex. Size the work; XS gets no ceremony, but it still gets the check. |
| "I'll just do this one thing first" | Check BEFORE doing anything. |
| "I know what that means" | Knowing the concept is not using the skill. Invoke it. |
| "The agent said it's done" | Reports are claims. Re-run the checks. |
| "Done, commit it" (any language: "bitti, commitle") | Load `verification-before-completion` first, then `git-workflow`. |

## Other harnesses

Skills name Claude Code tools in places. On another harness, map the names with `references/codex-tools.md`, `references/gemini-tools.md`, `references/opencode-tools.md` or `references/cursor-tools.md`. Those files map tool names only; every rule here and in each skill still applies.

## User instructions

User instructions (CLAUDE.md, AGENTS.md, GEMINI.md, direct requests) take precedence over skills, which override default behavior. A skill tells you HOW; the user tells you WHAT. Skip a skill's workflow only when the user has explicitly told you to.

Match the user's language (Turkish or English) in conversation; keep committed artifacts in English unless the user says otherwise.

Process ideas adapted from obra/superpowers `using-superpowers` and garrytan/gstack (both MIT); see `NOTICE.md` in the repository.
