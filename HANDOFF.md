# HANDOFF - superskill (work in progress)

This file is the complete brief for whoever (human or Claude Code session) continues building **superskill**. Read it fully before touching anything. Delete it in the final commit.

## 1. What the user (Yiğit Gümüş, github.com/yigitoo) asked for

> "One general superskill: a UI part, a backend part, a product-manager part; the PM gives orders to UI/frontend and backend, at industry standard; then set up the marketing parts. One single skill through which I control all of it." (translated from Turkish)

Follow-ups:
- Be inspired by **obra/superpowers** (style, process skills) and directly reuse parts that fit (MIT - keep attribution in `NOTICE.md`).
- Also look at **garrytan/gstack** (MIT) - "like these, it should contain everything".
- Decisions the user made: **new umbrella repo `yigitoo/superskill`** (ui-taste stays its own repo and is embedded as a module), **backend is stack-agnostic** (principles + decision matrices; TS-leaning examples are fine), **name = `superskill`**.
- The user plans to use it in **all his projects**; it must be public, star-worthy, richly documented (README like ui-taste's or better).
- User preferences: verify facts against sources instead of guessing; he writes in Turkish, wants deliverables (repo/docs) in English with an optional short Turkish section.

## 2. Product design (decided)

**One entry skill** `skills/superskill/SKILL.md` = router + operating model (already written - read it). Everything else is on-demand playbooks inside the same skill folder, so it is "one skill" for users, but it also ships as a **Claude Code plugin** (agents + hooks) like superpowers/gstack.

Operating model: a **product studio**. PM is the lead/controller; disciplines: Frontend, Backend, Marketing, QA/Review.
Pipeline: 0 Intake -> 1 Discover -> 2 Define [Gate A: PRD approved] -> 3 Design [Gate B: contract freeze] -> 4 Plan (work orders) -> 5 Build (FE ∥ BE ∥ MKT) -> 6 Verify [Gate C: release readiness] -> 7 Launch -> 8 Learn. Work sized XS/S/M/L (ceremony scales). Orders = **work-order files** with frontmatter (id, role, status, priority, size, depends_on) + Goal/Why/Contract/Acceptance (Given-When-Then)/Out of scope/DoD/Test plan. Reports use statuses DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT. After approval the PM makes logged **rulings** instead of stalling; stops only for irreversible, security-sensitive, publishing/spending, or hopeless-plan cases.

Workspace in target projects: `docs/superskill/{brief.md,prd/,rfc/,adr/,contracts/,work-orders/,marketing/,releases/}` (committed) + `.superskill/` (git-ignored: ledger.md, briefs, reports, review packages).

### Borrow from superpowers (obra/superpowers, MIT, Jesse Vincent)
- `using-superpowers` style entry rules + "Red Flags" rationalization tables (done in SKILL.md section 9).
- `brainstorming` -> `pm/intake.md`: look before you ask; one question at a time; understand *why*; lay out 2-3 approaches with a recommendation; short design doc; get approval; light "or I can just dive in" offer.
- `writing-plans` -> `pm/planning.md`: plan header (Goal, Architecture, Stack, Spec link, Global Constraints, Review Focus), tasks with Files / Interfaces (Consumes/Produces) / checkbox steps, task right-sizing, TDD steps.
- `subagent-driven-development` -> `pm/orchestration.md`: fresh subagent per work order, ledger file for compaction recovery, per-task review (spec compliance + quality), fix loop with a cap, final whole-branch review, continuous execution, rulings. Adapt `implementer-prompt.md` and `task-reviewer-prompt.md` into `prompts/` (role-specific: frontend, backend, marketing, reviewer). Key lines: "Do not trust the report", implementers don't spawn subagents, escalate with BLOCKED/NEEDS_CONTEXT.
- `test-driven-development` -> `engineering/tdd.md` (Iron Law: no production code without a failing test first; red-green-refactor; exceptions ask the user).
- `systematic-debugging` -> `engineering/debugging.md` (Iron Law: root cause before fixes; 4 phases; 3 failed fixes -> question architecture).
- `verification-before-completion` -> `engineering/verification.md` (Iron Law: no completion claims without fresh evidence; the gate function; claim->required-evidence table).
- `requesting/receiving-code-review`, `using-git-worktrees`, `finishing-a-development-branch`, `dispatching-parallel-agents` -> `engineering/code-review.md`, `engineering/git-workflow.md`, orchestration.
- Plugin packaging: `.claude-plugin/plugin.json` + `marketplace.json`, `hooks/hooks.json` SessionStart hook injecting a short "using superskill" reminder.
Source is cloned at `/home/claude/refs2/obra__superpowers` in the original session; re-clone if needed: `git clone --depth 1 https://github.com/obra/superpowers`.

### Borrow from gstack (garrytan/gstack, MIT, Garry Tan)
- `/office-hours`: PM pushes back on the framing, finds the better product inside the request, writes a design doc the other phases read -> fold into `pm/intake.md` + `pm/discovery.md` ("challenge the premise" step).
- `/autoplan` + `/plan-ceo-review`, `/plan-eng-review`, `/plan-design-review`, `/plan-devex-review`: multi-lens **plan review** before build that brings only taste/scope calls to the user in one approval -> add `pm/plan-review.md` (CEO/scope lens, design lens via ui-taste, eng lens: architecture, data flow, edge cases, test plan; devex lens for APIs/CLIs) and wire it into Gate B.
- `/review` (find bugs that pass CI but break prod; auto-fix obvious, ask the rest) and the **review panel** (several specialist reviewers + optionally a second model) -> `engineering/code-review.md` with specialist lenses (correctness/concurrency, security, data/migrations, performance, UX/a11y) and AUTO-FIXED / ASK classification.
- `/qa` (real browser: reproduce, fix root cause, add regression test, re-verify) -> `engineering/qa.md` using Claude in Chrome / Playwright.
- `/gstack-ship` (tests + review panel + docs check, PR body that carries its evidence "receipt") -> `pm/delivery.md` release flow + `templates/pr-body.md` with a check record.
- `/careful` / `/guard` destructive-command guard (PreToolUse hook on Bash) and **skill contracts** (Stop hook that blocks once if required outputs are missing) -> `hooks/` (opt-in, documented, conservative patterns: `rm -rf /`, `git push --force` to main, `DROP TABLE`, `git reset --hard`, etc.).
- `/retro`, `/document-release`, `/build-check`, `/land-and-deploy`, `/canary`, `/benchmark` -> fold into `pm/delivery.md` + `backend/operations.md`.
- ETHOS: measure, "delete what loses", keep passive context small (Core-N skills; context bill). Keep SKILL.md lean; everything else on demand.
Re-clone: `git clone --depth 1 https://github.com/garrytan/gstack` (read README.md, ETHOS.md, office-hours/, autoplan/, review/, qa/, ship/, careful/ SKILL files).

## 3. Verified standards to cite (checked Dec 2026)
- OWASP Top 10:**2025** (A01 Broken Access Control incl. SSRF, A02 Security Misconfiguration, A03 Software Supply Chain Failures (new), A04 Cryptographic Failures, A05 Injection, ... A09 Security Logging & Alerting Failures, A10 Mishandling of Exceptional Conditions (new)). Verify A06-A08 names at owasp.org/Top10/2025 before writing them.
- OWASP **ASVS 5.0.0** (May 2025, 17 chapters, revised levels) - use for the security checklist.
- **OpenAPI 3.2.0** (Sept 2025; streaming `itemSchema`, hierarchical tags, `query` method); 3.1 still widely tooled - recommend 3.1 or 3.2 depending on tooling.
- Errors: **RFC 9457** Problem Details (obsoletes 7807).
- **DORA**: five metrics (deployment frequency, change lead time, failed deployment recovery time, change failure rate, deployment rework rate); 2025 report renamed "State of AI-assisted Software Development".
- Accessibility: **WCAG 2.2** is current (also ISO/IEC 40500:2025); WCAG 3 is a working draft - target 2.2 AA.
- Others (stable, still worth a quick check when writing): OpenTelemetry (traces/metrics/logs), SLOs/error budgets (Google SRE), 12-factor, Conventional Commits 1.0, SemVer 2.0, Keep a Changelog, C4 model, ADRs (Nygard), RICE/MoSCoW/Kano, JTBD, North Star + HEART + AARRR, Core Web Vitals (LCP, INP, CLS).

## 4. State of the repo (what exists)

```
skills/superskill/
  SKILL.md                         DONE (router, org chart, sizing, pipeline, orders, discipline contract, workspace, index, red flags)
  playbooks/frontend/ui-taste/     DONE (embedded ui-taste; SKILL.md renamed GUIDE.md, frontmatter stripped)
  playbooks/{pm,engineering,frontend,backend,marketing}/   EMPTY - to write
  templates/ prompts/ scripts/     EMPTY - to write
.claude-plugin/ agents/ hooks/ docs/ examples/ .github/   EMPTY - to write
```

## 5. Remaining work (in order)

1. **PM playbooks** (`playbooks/pm/`): `intake.md`, `discovery.md`, `prd.md`, `prioritization.md`, `planning.md`, `plan-review.md` (new, gstack-style), `orchestration.md`, `delivery.md`, `metrics.md`.
2. **Engineering** (`playbooks/engineering/`): `tdd.md`, `debugging.md`, `verification.md`, `code-review.md` (panel), `qa.md` (new), `git-workflow.md`.
3. **Frontend**: `frontend/frontend.md` - architecture (routing, server/client boundaries, state: server state vs UI state, data fetching from the contract, generated typed clients, forms + validation shared with backend schemas), perf budgets (Core Web Vitals), a11y (WCAG 2.2 AA), testing (unit, component, e2e Playwright, visual), i18n; defer visual/motion decisions to `ui-taste/GUIDE.md`.
4. **Backend** (stack-agnostic): `backend.md` (overview + checklist), `stack-selection.md` (matrix: TS/Node, Go, Python, Rust, Java/Kotlin, Elixir; DBs; hosting - choose by team, latency, ecosystem; default "boring tech"), `architecture.md` (modular monolith first, C4, when to split, queues/outbox, caching), `api-design.md` (contract-first OpenAPI, resource naming, RFC 9457 errors, cursor pagination, idempotency keys, versioning, rate limits, webhooks, mock servers for FE), `data.md` (modeling, migrations expand/contract, indexes, transactions, soft delete, multi-tenancy, backups/PITR), `security.md` (OWASP Top 10:2025 + ASVS 5 mapped checklist, authn/authz, secrets, supply chain/SBOM, LLM prompt-injection for AI features), `operations.md` (OTel, SLOs, structured logs, CI/CD, environments, feature flags, deploy strategies, incident/runbooks, DORA).
5. **Marketing**: `positioning.md` (ICP, JTBD, alternatives, unique value, positioning statement, messaging house), `copywriting.md` (landing page structure, headline formulas, voice, proof; feeds FE work orders as a copy deck), `launch.md` (tiers, channels: Product Hunt, HN, X/LinkedIn, communities, email; T-minus checklist), `seo.md` (technical + content + programmatic, metadata, sitemaps, structured data), `growth.md` (AARRR, activation, analytics event taxonomy, UTM, experiments, lifecycle email, pricing page).
6. **Templates**: brief, PRD, RFC, ADR, work-order, report, api-contract (OpenAPI skeleton), test-plan, release-notes, pr-body (with check record), launch-plan, positioning, copy-deck, status-report, ledger, retro.
7. **Prompts** (`prompts/`): `frontend-implementer.md`, `backend-implementer.md`, `marketing-implementer.md`, `reviewer.md` (spec + quality, do-not-trust-the-report), `plan-reviewer.md`.
8. **Scripts** (Node, zero deps): `init.mjs` (create workspace, add `.superskill/` to .gitignore, idempotent, `--dir`), `new.mjs` (doc from template with auto IDs: WO-0001, ADR-0001...), `board.mjs` (parse work-order frontmatter -> kanban text/`--json`, dependency check, cycle detection, "ready to start" list), `detect-stack.mjs` (generalize ui-taste's detector to backend: Go/Python/Rust/Java markers, DB/ORM, Docker, CI).
9. **Plugin**: `.claude-plugin/plugin.json` (name `superskill`, version 1.0.0, author Yiğit Gümüş, license MIT, `agents` paths), `.claude-plugin/marketplace.json` (source `./`), `agents/superskill-{frontend,backend,marketing,reviewer}.md` (frontmatter: name, description, tools, model), `hooks/hooks.json` (SessionStart reminder; optional destructive guard as documented opt-in).
10. **Repo docs**: README (star-worthy: hero, demo transcript, install via `npx skills add yigitoo/superskill`, `/plugin marketplace add yigitoo/superskill`, curl install.sh; org-chart diagram (mermaid), pipeline, what's inside, credits to superpowers + gstack + ui-taste libraries, Turkish summary), `docs/{INSTALL,PHILOSOPHY,WORKFLOW,FAQ}.md`, `examples/` (end-to-end sample: idea -> PRD -> contract -> work orders -> launch plan for a small SaaS), `NOTICE.md` (superpowers MIT text + gstack MIT text + what was adapted), `LICENSE` (MIT, Yiğit Gümüş 2026), `CHANGELOG.md`, `CONTRIBUTING.md`, `install.sh` (copy of ui-taste's installer adapted; `--agents` flag copies agents into `.claude/agents`), CI (`check.yml`: frontmatter, `node --check`, `bash -n`, internal link check; `release.yml`: zip `skills/superskill` -> `superskill.skill` on tag or published release - see ui-taste's workflows).
11. **Verify**: run scripts on a fixture project, link check, `claude plugin validate .` if the CLI is available, test install from GitHub. Then create release v1.0.0 (if the session can't create releases via API, ask the user or use the browser) and set topics.

## 6. Quality bar
- Write in English, plain ASCII punctuation in skill files where practical.
- Each playbook: purpose, when to use, the Iron Law (if any), process steps, checklists, red flags table, outputs, links. Keep each 80-250 lines; no fluff.
- Never copy large verbatim chunks from other projects except MIT-licensed superpowers/gstack text that is genuinely reused (attributed in NOTICE.md).
- Don't invent facts or versions; verify (web or source) and cite.
- Reference: the ui-taste repo (`github.com/yigitoo/ui-taste`) shows the expected polish for README, CI, install script.
