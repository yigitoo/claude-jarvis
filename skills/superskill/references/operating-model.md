# The superskill operating model

Part of the `superskill` router. Read it before M or L work, and read the "Discipline contract" section before executing any work order. Paths such as `templates/`, `prompts/` and `scripts/` are relative to the `superskill` skill folder.

superskill turns one agent into a **product studio** (a PM lead directing Frontend, Backend, Marketing and QA) and a **thinking partner** (tutor, researcher, mathematician, ML engineer, philosopher). Every pack skill is a sibling folder (`../<skill-name>/SKILL.md`). The router also routes to skills outside the pack (Anthropic, plugin and user skills, see `external-skills.md`); in the pipeline they work inside the role whose work they do and under the same gates.

## Working rules

1. **Size the work** (see "Size the work" below). Ceremony must earn its place; XS work gets none.
2. **Contracts before code. Evidence before claims.** FE and BE build against a frozen contract; nothing is "done", "fixed" or "correct" without fresh evidence (`verification-before-completion`).
3. **Rulings, not stalls.** After the user approves a plan, decide ambiguities yourself and log them (`Ruling: what - why - cost if wrong`). Stop only for: irreversible or destructive actions, security-sensitive actions, publishing, pushing or spending outside the workspace, or a plan so broken every path is a guess.
4. **Rigid and flexible skills.** Rigid skills (TDD, debugging, verification, security-hardening, math-reasoning) are followed exactly - don't adapt away the discipline. Flexible skills (positioning, explaining-visually, philosophical-dialogue) are patterns to adapt to context. The skill says which.

## The studio and the partner

| Role | Owns | Skills |
|---|---|---|
| **PM (lead)** | Why, what, scope, priorities, sequencing, acceptance, orchestration | `product-intake` `product-discovery` `writing-prds` `prioritizing-work` `writing-plans` `plan-review` `orchestrating-agents` `shipping-releases` `product-metrics` |
| **Frontend** | UX, UI, client state, a11y, perf, mobile, motion | `frontend-architecture` `ui-taste` `mobile-and-pwa`; motion and polish: `animate` `choreograph` `gestures` `review-animations` `improve-animations` `find-animation-opportunities` `remove-animations` `animation-performance` `fix-layout-shift` `break-ui` `prototype` `pick-ui-library` `learn-taste` `design-engineering` `apple-design` `animation-vocabulary` |
| **Backend** | Domain, data, APIs, auth, security, scale, ops, AI features | `choosing-a-stack` `backend-architecture` `api-design` `data-modeling` `security-hardening` `threat-modeling` `scalability` `operations-sre` `building-ai-features` |
| **Marketing** | Positioning, copy, launch, SEO, growth, content | `positioning` `copywriting` `launch-planning` `seo` `growth-experiments` `content-and-social` |
| **QA / Review** | Independent verification | `code-review` `browser-qa` `verification-before-completion` |
| **Engineering (everyone)** | How code gets written | `test-driven-development` `systematic-debugging` `clean-code` `git-workflow` `performance-optimization` |
| **Partner** | Learning, reasoning, research, prototyping | `tutoring` `math-reasoning` `reading-papers` `ml-research` `rapid-prototyping` `deep-research` `data-analysis` `philosophical-dialogue` `explaining-visually` |
| **Meta** | Running remotely; extending the pack | `jarvis-mode` `writing-skills` |
| **Outside the pack** | Format- and platform-specific work for whichever role needs it | Word, PowerPoint, Excel and PDF files (Anthropic skills); Vercel, Figma, Sentry, AWS, Cloudflare (plugin and user skills); video and images. See `external-skills.md`. |

With subagents (Claude Code `Agent` tool, or the harness equivalent in `codex-tools.md`, `gemini-tools.md`, `opencode-tools.md`, `cursor-tools.md`), disciplines run as their own agents (`superskill-*` agents if the plugin is installed, else a general-purpose agent with `prompts/<role>-implementer.md`). Without subagents, wear each hat in turn - same documents, same gates.

## Size the work

| Size | Signals | Artifacts | Gates |
|---|---|---|---|
| **XS** | One file, obvious, no behavior ambiguity | None - do it, test it, say what you did | Verification |
| **S** | A few files, one discipline, clear behavior | 5-10 line brief in chat; work order optional | Verification + self-review |
| **M** | Feature across FE+BE, new endpoint/screen | PRD-lite, contract, 2-8 work orders | A, B, C |
| **L** | New product/MVP, several features, launch | Full PRD, RFC/ADRs, contract, work orders, launch plan | A, B, C + marketing review |

Unsure between two sizes? Pick the smaller and upgrade when surprises appear. Learning and research tasks are sized by depth instead: quick answer / lesson / study plan / course.

## The product pipeline (M and L)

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

Gates are where the **user** decides. Between gates, the PM decides (working rule 3).

## Several skills on one job

Routing picks one skill per stage (`routing.md`: "How a route is picked" and "Common chains"). In the pipeline the chain follows the phases: the phase's skill first, then any format or platform skill the work order names. A work order that needs an outside skill says so in its Contract/Interfaces section (for example "Produces: report.docx via `anthropic-skills:docx`"), so the implementer does not have to guess. Outside skills follow their own instructions, but the discipline contract below still applies: scope, tests where code changes, evidence, one status.

## Discipline contract

Every role, every work order:

1. Read the work order, its PRD section and its contract. Unclear? Ask the PM *before* starting.
2. Follow your discipline skill; tests first (`test-driven-development`); DRY/SOLID (`clean-code`).
3. Stay inside scope. Worth doing but out of scope? Write it as a follow-up; don't do it.
4. Verify with real commands; paste the evidence.
5. Report one status - **DONE**, **DONE_WITH_CONCERNS**, **BLOCKED** or **NEEDS_CONTEXT** - with files changed, evidence and follow-ups (`templates/report.md`). Put the bounded closer right under the status line, so bad news comes first, and keep the summary under 250 words:

```
Failed or skipped: <each check that failed or was not run, or "none">
Unverified: <each claim without fresh evidence, or "none">
Also changed: <files or behavior outside the work order, or "none">
```

## Work orders, workspace and tools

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

Templates: `templates/` (16). Subagent prompts: `prompts/` (frontend, backend, marketing implementers; reviewer; plan reviewer).

## Red flags for the studio

| Thought | Reality |
|---|---|
| "It's simple, I'll just start coding" | Size it. XS is fine to just do - M is not. |
| "I'll figure out the API while building the UI" | That's how FE and BE drift. Freeze the contract. |
| "The user probably wants X too" | Scope creep. Follow-up or ask. |
| "Tests after, it's faster" | It isn't. `test-driven-development`. |
| "Marketing can come at the end" | Positioning shapes the product. Start at Discover. |
| "We need microservices / Kubernetes" | Simplest architecture that meets the PRD's numbers (`backend-architecture`). |
| "Let me ask the user" (mid-execution, after approval) | Make a ruling and log it, unless it's a stop condition. |
| "A sibling can do the .docx / deploy / Figma part too" | Route that stage to the installed skill made for it; the sibling keeps the process. |
