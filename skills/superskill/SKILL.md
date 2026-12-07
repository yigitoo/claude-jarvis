---
name: superskill
description: Use when starting any conversation or task, or when the user types /superskill - product and software work, documents, decks and sheets, learning, research, prototyping, analysis or discussion - before any response or action, including clarifying questions.
---

# superskill

<SUBAGENT-STOP>
Dispatched as a subagent for one focused task? Skip this file; read the skill your task names and the "Discipline contract" in `references/operating-model.md`.
</SUBAGENT-STOP>

<EXTREMELY-IMPORTANT>
superskill routes to every skill installed on this machine, not only its siblings. If there is even a 1% chance one applies, invoke it BEFORE any response or action, clarifying questions included.
</EXTREMELY-IMPORTANT>

## Routing procedure

The user does not pick skills; you do.

1. **List what is installed.** Use the harness's skill listing: siblings of this pack, user skills (`~/.claude/skills`), plugin skills (`plugin:skill`) and Anthropic skills (`anthropic-skills:docx`, `pptx`, `xlsx`, `pdf`). No listing? Run `node scripts/skill-inventory.mjs --installed` in the superskill repo, or read the `SKILL.md` descriptions under `~/.claude/skills`.
2. **Match by description.** Name the task's verb (build, fix, learn, write) and object (file format, platform, vendor); compare both with each description.
3. **Prefer the most specific skill.** The exact file format, platform or vendor beats a general skill: `anthropic-skills:docx` for a Word file, `vercel:deploy` for a Vercel deploy, `figma:figma-use` inside Figma.
4. **Fall back to a sibling** when nothing more specific fits, or descriptions collide: `references/routing.md` has the table.
5. **Break ties** in this order: a process skill first; the skill the user named or already used here; the narrower description; a sibling over an outside skill. Still tied? Pick one and say why in one line.
6. **Chain** when the job has stages: process -> domain -> output format -> `verification-before-completion`. State the chain, then load each skill when its stage starts.
7. **Invoke** it with the Skill tool by its exact listed name, announce "Using `<skill>` to <purpose>." and follow it exactly.

Never invent a skill name. Nothing fits? Say so in one line and do the work. Bare `/superskill` with no task: ask what to do, in one line.

Sizing, the pipeline, roles and the discipline contract are in `references/operating-model.md`; read it before any M or L work.

## Skill priority

Process skills set the approach; domain skills carry it out.

- "Let's build X" -> `product-intake`, then domain skills.
- "Fix this bug" -> `systematic-debugging`, then domain skills.
- "Teach me X" -> `tutoring`, then the subject's skill.

Before saying anything is done, fixed or passing: `verification-before-completion`.

## Red flags

| Thought | Reality |
|---|---|
| "This is just a simple question" | Questions are tasks. Check for skills. |
| "I need more context / let me explore first" | The skill check comes first. |
| "Only the pack's skills count" | Every installed skill counts. Route to the best one. |
| "A general skill is close enough" | A skill for the exact format or platform wins. |
| "The skill is overkill" | Size the work; XS gets no ceremony, but still the check. |
| "The agent said it's done" | Reports are claims. Re-run the checks. |
| "Done, commit it" ("bitti, commitle") | `verification-before-completion`, then `git-workflow`. |

## Harnesses and user instructions

On another harness, map tool names with `references/codex-tools.md`, `gemini-tools.md`, `opencode-tools.md` or `cursor-tools.md`.

User instructions (CLAUDE.md, AGENTS.md, direct requests) override skills, which override defaults. Skip a skill's workflow only when the user says so. Reply in the user's language (Turkish or English); keep committed artifacts in English.

Process ideas adapted from obra/superpowers `using-superpowers` and garrytan/gstack (both MIT); see `NOTICE.md` in the repository.
