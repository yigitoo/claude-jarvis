# superskill pack conventions

Part of `writing-skills`. Read before creating or restructuring any skill in this pack. These rules are what `scripts/check-skills.mjs` enforces plus what reviewers check by hand.

## Layout and installation

```
skills/
  superskill/                 router + operating model + shared assets
    SKILL.md                  routes user intent to skills (one row per skill)
    templates/                work-order.md, report.md, prd.md, rfc.md, adr.md, test-plan.md, pr-body.md, ...
    prompts/                  reviewer.md, plan-reviewer.md, *-implementer.md (subagent dispatch prompts)
    scripts/                  init.mjs, new.mjs, board.mjs, detect-stack.mjs
  <skill-name>/
    SKILL.md
    references/*.md
    examples/*.md
    scripts/*
```

`install.sh` copies every `skills/*` folder side by side into the target skills directory (`~/.claude/skills`, `./.claude/skills`, or `--dir`). Consequences:

- A skill reaches another skill only **by name** (in backticks) or via `../<skill-name>/...`.
- A skill reaches shared assets as `../superskill/templates/<file>`, `../superskill/prompts/<file>`, `../superskill/scripts/<file>`.
- Nothing outside `skills/` is installed: never point a skill at repo-root files (`hooks/`, `docs/`, `apps/`). Describe how the user enables or obtains them instead.
- There is no `playbooks/` directory any more. The checker fails on any `playbooks/` path.

## Frontmatter (exact)

```yaml
---
name: <folder-name>
description: Use when <concrete triggering situations, symptoms, phrases> - <what it gives, briefly>.
---
```

- `name`: lowercase letters, digits, single hyphens; 1-64 chars; identical to the folder name. Prefer verb-first or gerund names that say what you do (`writing-plans`, `systematic-debugging`, `shipping-releases`).
- `description`: starts with `Use when`, third person, <= 1024 characters, no workflow summary. See `discovery-and-descriptions.md`.
- No other frontmatter fields unless the whole pack adopts them (other fields break uploads outside Claude Code).

## SKILL.md body

Target 200-450 lines; hard ceiling 500 (Agent Skills guidance). Sections, in order:

1. `# Title` and **Overview** - the core principle in 1-2 sentences.
2. **When to use** - concrete situations; **when not** to use it and which skill to use instead.
3. **The Iron Law** in a code block - only if the discipline has one.
4. **The process** - numbered steps; checklists with `- [ ]` and the instruction to create a todo per item.
5. **Worked example(s)** - good vs bad, real code or text. No `foo`/`bar`, no `<placeholder>`-only examples.
6. **Common rationalizations** - `| Excuse | Reality |`, from observed behavior.
7. **Red flags - STOP** - short self-check list.
8. **Quick reference** - a table.
9. **Integration** - which skills come before/after (by name), which shared templates/prompts/scripts it uses, which references it has.
10. Attribution footer when adapting outside work: `Adapted from obra/superpowers <skill> (MIT).` / `garrytan/gstack <skill> (MIT)`.

Push depth into `references/*.md` (80-300 lines each). Each reference starts with one line saying which skill it belongs to and when to load it. References never chain to other references.

## Cross-references

| Need | Write |
|---|---|
| Another skill is mandatory here | `**REQUIRED:** use the \`test-driven-development\` skill` |
| Background the reader must have | `**REQUIRED BACKGROUND:** \`systematic-debugging\`` |
| Optional related skill | plain backticked name: `` `browser-qa` `` |
| Shared template | `` `../superskill/templates/report.md` `` |
| Own reference | `` `references/lenses.md` `` |
| Own script | `bash scripts/x.sh` / `node scripts/x.mjs` - always through the interpreter (packagers may strip exec bits) |

Never use `@file` includes (they force-load content) and never link into another skill's `references/` - name the skill and let it route.

Fixed skill names (use exactly):

- PM: `product-intake`, `product-discovery`, `writing-prds`, `prioritizing-work`, `writing-plans`, `plan-review`, `orchestrating-agents`, `shipping-releases`, `product-metrics`, `jarvis-mode`
- Engineering: `test-driven-development`, `systematic-debugging`, `verification-before-completion`, `code-review`, `browser-qa`, `git-workflow`, `clean-code`, `performance-optimization`, `writing-skills`
- Frontend: `frontend-architecture`, `ui-taste`, `mobile-and-pwa`
- Backend: `choosing-a-stack`, `backend-architecture`, `api-design`, `data-modeling`, `security-hardening`, `threat-modeling`, `scalability`, `operations-sre`, `building-ai-features`
- Marketing: `positioning`, `copywriting`, `launch-planning`, `seo`, `growth-experiments`, `content-and-social`
- Learning and thinking: `tutoring`, `reading-papers`, `math-reasoning`, `ml-research`, `rapid-prototyping`, `deep-research`, `data-analysis`, `philosophical-dialogue`, `explaining-visually`

A new skill name must not collide with these; add it to the router.

## Workspace conventions (unchanged across the pack)

Skills that produce artifacts write them to the user's project, never into the skill folder:

```
docs/superskill/
  brief.md  prd/  rfc/  adr/  contracts/  work-orders/  marketing/  releases/
.superskill/
  ledger.md  reports/  reviews/
```

- Work-order statuses (frontmatter): `todo | in_progress | in_review | blocked | done` (`../superskill/scripts/board.mjs` reads them).
- Report statuses: `DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT` (`../superskill/templates/report.md`).
- Gates: A (PRD approved), B (contract/plan approved), C (release readiness) - owned by the PM skills.
- New documents come from templates via `node ../superskill/scripts/new.mjs <type> "<title>"`; the workspace is created with `node ../superskill/scripts/init.mjs`.

## Writing style

- Plain ASCII punctuation: `-` not em dashes, `->` not arrows, straight quotes. (Non-ASCII is fine inside test data that is *about* unicode.)
- English. Dense, operational, opinionated, correct. No marketing tone, no filler, no emojis.
- Imperative voice for steps ("Run", "Record"), declarative for rules.
- Facts that can age (versions, thresholds, standards) are verified against the primary source when written; note the version you verified against when it matters (e.g. "verified with Playwright 1.65").
- Code examples: one language per example, the one most relevant to the pack (TypeScript for app code and tests, shell for repo operations, SQL for data, Python for ML). Examples must run or type-check.

## Shipping checklist

```bash
node scripts/check-skills.mjs          # frontmatter, names, descriptions, links, router coverage
node scripts/check-links.mjs           # markdown links resolve
wc -l skills/<name>/SKILL.md skills/<name>/references/*.md
```

- [ ] Checker clean for the new/changed skill.
- [ ] Line budgets respected.
- [ ] Scripts run with `--help` and on a real input; snippets executed or type-checked.
- [ ] Router row added (or requested from the router's owner).
- [ ] Integration sections of neighboring skills mention the new skill where it fits.
- [ ] Baseline and GREEN scenario results summarized in the PR or report (scenario, runs, before/after behavior).
