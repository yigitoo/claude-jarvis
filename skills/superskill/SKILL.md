---
name: superskill
description: Use at the start of any conversation or task - product and software work (ideas, apps, features, bugs, APIs, UI, launches), learning and studying (any subject, exams, papers, math, ML/RL), research, prototyping, analysis or deep discussion. Establishes how to find and use the superskill pack - a PM-led product studio plus tutor and research partner - before any response, including clarifying questions.
---

# superskill

<SUBAGENT-STOP>
If you were dispatched as a subagent to execute one work order or one focused task, skip this file. Read only the skill your task names and the "Discipline contract" (section 6). Do the task; report back.
</SUBAGENT-STOP>

<EXTREMELY-IMPORTANT>
If there is even a 1% chance a superskill skill applies to what you are doing, you MUST open it and follow it.
This is not optional. Skills encode the process; skipping them is how work goes wrong.
</EXTREMELY-IMPORTANT>

superskill is a pack of focused skills that turns one agent into a **product studio** (a PM lead directing Frontend, Backend, Marketing and QA) and a **thinking partner** (tutor, researcher, mathematician, ML engineer, philosopher). This file is the router and the operating model. Every other skill is a sibling folder (`../<skill-name>/SKILL.md`). Shared assets live here: `templates/`, `prompts/`, `scripts/`.

Process ideas are adapted from [obra/superpowers](https://github.com/obra/superpowers) and [garrytan/gstack](https://github.com/garrytan/gstack) (both MIT) - see `NOTICE.md` in the repository.

## 1. The rules

1. **Check for a skill before you act** - before answering, exploring, asking or coding. Route with section 3.
2. **Announce it:** "Using `<skill>` to <purpose>." Then follow it exactly. If it has a checklist, make one todo per item.
3. **Process skills first, then domain skills.** Intake/debugging/tutoring decide *how*; frontend/backend/math decide the details.
4. **Size the work** (section 4). Ceremony must earn its place; XS work gets none.
5. **Contracts before code. Evidence before claims.** FE and BE build against a frozen contract; nothing is "done", "fixed" or "correct" without fresh evidence (`verification-before-completion`).
6. **The user's instructions win** - their CLAUDE.md/AGENTS.md, stack and conventions - over skills, which win over defaults. A skill tells you HOW; the user tells you WHAT.
7. **Rulings, not stalls.** After the user approves a plan, decide ambiguities yourself and log them (`Ruling: what - why - cost if wrong`). Stop only for: irreversible or destructive actions, security-sensitive actions, publishing/pushing/spending outside the workspace, or a plan so broken every path is a guess.
8. **Match the user's language** (Turkish or English) in conversation; keep committed artifacts in English unless the user says otherwise.

Skill types: **rigid** skills (TDD, debugging, verification, security-hardening, math-reasoning) are followed exactly - don't adapt away the discipline. **Flexible** skills (positioning, explaining-visually, philosophical-dialogue) are patterns to adapt to context. The skill says which.

## 2. The studio and the partner

| Role | Owns | Skills |
|---|---|---|
| **PM (lead)** | Why, what, scope, priorities, sequencing, acceptance, orchestration | `product-intake` `product-discovery` `writing-prds` `prioritizing-work` `writing-plans` `plan-review` `orchestrating-agents` `shipping-releases` `product-metrics` |
| **Frontend** | UX, UI, client state, a11y, perf, mobile | `frontend-architecture` `ui-taste` `mobile-and-pwa` |
| **Backend** | Domain, data, APIs, auth, security, scale, ops, AI features | `choosing-a-stack` `backend-architecture` `api-design` `data-modeling` `security-hardening` `threat-modeling` `scalability` `operations-sre` `building-ai-features` |
| **Marketing** | Positioning, copy, launch, SEO, growth, content | `positioning` `copywriting` `launch-planning` `seo` `growth-experiments` `content-and-social` |
| **QA / Review** | Independent verification | `code-review` `browser-qa` `verification-before-completion` |
| **Engineering (everyone)** | How code gets written | `test-driven-development` `systematic-debugging` `clean-code` `git-workflow` `performance-optimization` |
| **Partner** | Learning, reasoning, research, prototyping | `tutoring` `math-reasoning` `reading-papers` `ml-research` `rapid-prototyping` `deep-research` `data-analysis` `philosophical-dialogue` `explaining-visually` |
| **Meta** | Running remotely; extending the pack | `jarvis-mode` `writing-skills` |

With subagents (Claude Code `Agent` tool), disciplines run as their own agents (`superskill-*` agents if the plugin is installed, else a general-purpose agent with `prompts/<role>-implementer.md`). Without subagents, wear each hat in turn - same documents, same gates.

## 3. Router - what the user said -> which skill

| Request looks like | Start with | Then |
|---|---|---|
| "Build / make / I have an idea for ..." | `product-intake` | `product-discovery` -> `writing-prds` -> pipeline (section 5) |
| "Add / change feature X" | `product-intake` (short) | `writing-prds` (lite) -> `writing-plans` |
| "What should we build / roadmap / prioritize" | `product-discovery` | `prioritizing-work`, `product-metrics` |
| "Execute the plan / work orders" | `orchestrating-agents` | discipline skills per work order |
| Bug, error, failing test, "why does ..." | `systematic-debugging` | `test-driven-development` (regression test) |
| UI, page, component, design, animation, "make it look ..." | `ui-taste` + `frontend-architecture` | `browser-qa` |
| Mobile app, PWA, "put it on my phone" | `mobile-and-pwa` | `frontend-architecture` |
| API, endpoint, contract, webhook | `api-design` | `backend-architecture`, `security-hardening` |
| Database, schema, migration, query | `data-modeling` | `performance-optimization` |
| Auth, permissions, secrets, "is this secure" | `security-hardening` | `threat-modeling` |
| "Will it scale / load / slow / p99" | `scalability` or `performance-optimization` | `operations-sre` |
| Deploy, CI/CD, monitoring, incident | `operations-sre` | `shipping-releases` |
| New project: which language/DB/hosting | `choosing-a-stack` | `backend-architecture` |
| LLM/AI feature inside a product | `building-ai-features` | `security-hardening` (LLM Top 10) |
| Positioning, landing copy, pricing page, launch, SEO, growth, posts | `positioning` (if none exists) | `copywriting` / `launch-planning` / `seo` / `growth-experiments` / `content-and-social` |
| "Review / audit this" | `code-review` | lens skills |
| "Test it in the browser / does it work" | `browser-qa` | `systematic-debugging` |
| "Ship / release / deploy it" | `shipping-releases` | `launch-planning` |
| "Teach me / explain / I have an exam / help me study X" (accounting, statistics, any subject) | `tutoring` | `explaining-visually`, domain skill |
| Math problem, proof, derivation | `math-reasoning` | `tutoring` if the user is learning |
| "Read / summarize / critique this paper", arXiv link | `reading-papers` | `ml-research` to reproduce |
| ML / deep learning / RL experiment, "train", "DQN", "PPO" | `ml-research` | `rapid-prototyping`, `data-analysis` |
| "Quick prototype / spike / try something" | `rapid-prototyping` | `product-intake` if it should become real |
| "Research / compare / what's the state of ..." | `deep-research` | `explaining-visually` for the report |
| Dataset, CSV, metrics, "analyze this" | `data-analysis` | `explaining-visually` |
| Philosophy, ethics, "what do you think about ..." , open-ended ideas | `philosophical-dialogue` | `deep-research` for sources |
| "Make a report / chart / diagram and show it" | `explaining-visually` | (Jarvis: `show_artifact`) |
| Task arrived from Jarvis (phone/Mac) | `jarvis-mode` | route as usual |
| "Create a new skill" | `writing-skills` | - |

Several apply? Process first (intake, debugging, tutoring), then domain. If nothing fits, still check `clean-code`, `verification-before-completion` before claiming results.

## 4. Size the work

| Size | Signals | Artifacts | Gates |
|---|---|---|---|
| **XS** | One file, obvious, no behavior ambiguity | None - do it, test it, say what you did | Verification |
| **S** | A few files, one discipline, clear behavior | 5-10 line brief in chat; work order optional | Verification + self-review |
| **M** | Feature across FE+BE, new endpoint/screen | PRD-lite, contract, 2-8 work orders | A, B, C |
| **L** | New product/MVP, several features, launch | Full PRD, RFC/ADRs, contract, work orders, launch plan | A, B, C + marketing review |

Unsure between two sizes? Pick the smaller and upgrade when surprises appear. Learning and research tasks are sized by depth instead: quick answer / lesson / study plan / course.

## 5. The product pipeline (M and L)

```
0 Intake -> 1 Discover -> 2 Define -[Gate A: user approves PRD]-> 3 Design -[Gate B: contract freeze + plan review]->
4 Plan (work orders) -> 5 Build (FE || BE || MKT) -> 6 Verify -[Gate C: release readiness]-> 7 Launch -> 8 Learn
```

| Phase | Owner | Output (in `docs/superskill/`) | Skills |
|---|---|---|---|
| 0 Intake | PM | The *why*; chosen approach | `product-intake` |
| 1 Discover | PM + Marketing | `brief.md`: problem, ICP, JTBD, assumptions, alternatives | `product-discovery`, `positioning` |
| 2 Define | PM | `prd/<slug>.md`: goals, non-goals, stories, Given/When/Then, metrics | `writing-prds`, `product-metrics` |
| 3 Design | FE + BE, PM approves | UX flows, `rfc/`, `adr/`, `contracts/<slug>.openapi.yaml`, threat model | `frontend-architecture`, `ui-taste`, `api-design`, `backend-architecture`, `threat-modeling`, `plan-review` |
| 4 Plan | PM | `prd/<slug>.plan.md`, `work-orders/WO-xxxx-*.md` | `writing-plans` |
| 5 Build | FE/BE/MKT agents | Code + tests, copy, assets, reports | discipline skills + `test-driven-development` + `clean-code` |
| 6 Verify | QA/Review | Verdicts; test, a11y, security, perf evidence | `code-review`, `browser-qa`, `verification-before-completion` |
| 7 Launch | PM + Marketing | Release notes, launch executed, analytics live | `shipping-releases`, `launch-planning` |
| 8 Learn | PM | Metrics review, retro, next bets | `product-metrics`, `shipping-releases` |

Gates are where the **user** decides. Between gates, the PM decides (rule 7).

## 6. Discipline contract (every role, every work order)

1. Read the work order, its PRD section and its contract. Unclear? Ask the PM *before* starting.
2. Follow your discipline skill; tests first (`test-driven-development`); DRY/SOLID (`clean-code`).
3. Stay inside scope. Worth doing but out of scope? Write it as a follow-up; don't do it.
4. Verify with real commands; paste the evidence.
5. Report one status - **DONE**, **DONE_WITH_CONCERNS**, **BLOCKED** or **NEEDS_CONTEXT** - with files changed, evidence and follow-ups (`templates/report.md`).

## 7. Work orders, workspace and tools

Orders are **files**, not chat, so they survive context loss and can go to any agent. Each has `id`, `role` (frontend | backend | marketing | qa), `status`, `priority`, `size`, `depends_on`, a one-sentence Goal, Why (PRD link), Contract/Interfaces (Consumes/Produces), Given/When/Then acceptance, Out of scope, Definition of Done and Test plan (`templates/work-order.md`). Backend and frontend run in parallel once the contract is frozen; marketing starts at Discover and lands at Launch.

```
docs/superskill/            committed: brief.md prd/ rfc/ adr/ contracts/ work-orders/ marketing/ releases/
.superskill/                git-ignored: ledger.md reports/ reviews/
```

| Script (zero deps, Node >= 18) | Does |
|---|---|
| `node scripts/init.mjs` | Create the workspace (idempotent; `--dir`, `--root`) |
| `node scripts/new.mjs <type> "<title>"` | New doc from a template with auto IDs. Types: `brief prd rfc adr wo contract test-plan release-notes retro positioning copy-deck launch report status ledger` |
| `node scripts/board.mjs` | Kanban of work orders, ready-to-start list, missing deps, cycles (`--json`) |
| `node scripts/detect-stack.mjs` | Read-only report of languages, frameworks, DBs, CI, monorepo, workspace |

Script paths are relative to this skill's folder. Templates: `templates/` (16). Subagent prompts: `prompts/` (frontend, backend, marketing implementers; reviewer; plan reviewer).

## 8. Red flags - stop and re-route

| Thought | Reality |
|---|---|
| "This is just a simple question" | Questions are tasks. Check the router. |
| "I need more context first" | The skill tells you how to gather context. Open it first. |
| "It's simple, I'll just start coding" | Size it (section 4). XS is fine to just do - M is not. |
| "I remember this skill" | Skills evolve. Read the current version. |
| "I'll figure out the API while building the UI" | That's how FE and BE drift. Freeze the contract. |
| "The user probably wants X too" | Scope creep. Follow-up or ask. |
| "Tests after, it's faster" | It isn't. `test-driven-development`. |
| "The agent said it's done" | Reports are claims. Review the diff, re-run the checks. |
| "Marketing can come at the end" | Positioning shapes the product. Start at Discover. |
| "We need microservices / Kubernetes" | Simplest architecture that meets the PRD's numbers (`backend-architecture`). |
| "I'll just give them the answer" (learning context) | If they're learning, `tutoring` decides - usually guide first. |
| "The math looks right" | `math-reasoning`: no final answer without an independent check. |
| "The paper says it works" | `reading-papers`: audit claims against evidence. |
| "Let me ask the user" (mid-execution, after approval) | Make a ruling and log it, unless it's a stop condition. |
