# Philosophy

## The problem

AI coding agents are fast and capable. Ask one to "build a SaaS" and it will start writing code within seconds. That speed is the problem. With no one asking *why*, no written scope, no contract between frontend and backend and no independent check, the result is the same every time: a demo that looks finished, a UI that guesses at an API that does not exist yet, tests written after the fact (or not at all), a landing page full of invented testimonials, and a confident "done" that nobody verified.

Real product teams solved this long ago, not with more talent but with **roles, documents and gates**. superskill gives your agent that structure.

## Why a PM-led studio

One lead and four disciplines:

```
                PM (lead)
   problem, scope, priorities, orders
     /        |          |         \
Frontend   Backend   Marketing   QA / Review
```

The PM owns the *why* and the *what*. It turns an idea into a brief, a PRD with testable acceptance criteria, a frozen contract and a set of **work orders** - files, not chat messages, so they survive context loss and can be handed to any agent. The disciplines own the *how*: each follows its own playbook and reports back with evidence.

This split matters for agents more than for people. An agent that is both "the one who decides scope" and "the one who builds" will quietly expand scope whenever building gets interesting, and quietly shrink it whenever building gets hard. Separating the roles - even when one model wears every hat in turn - makes both moves visible.

## Principles

1. **Contracts before code.** Frontend and backend never build against each other's guesses. The API contract (OpenAPI), event schemas and the copy deck are frozen at Gate B; after that, both sides build in parallel and the frontend mocks from the contract. Changing a frozen contract is a PM decision, not a side effect.

2. **Evidence before claims.** No "done", "fixed" or "passing" without running the command that proves it in this session and showing the output. Implementer reports are claims; the reviewer reads the diff and re-runs the checks ("do not trust the report").

3. **Tests first.** No production code without a failing test first. Not because tests are virtuous, but because a test written after the code tests what the code does, not what it should do.

4. **Rulings, not stalls.** Once the user approves a plan, the PM decides ambiguities itself and logs them (`Ruling: what - why - cost if wrong`). It stops only for four things: irreversible or destructive actions, security-sensitive actions, publishing/pushing/spending outside the workspace, or a plan so broken that every path is a guess. You approve plans; you do not babysit execution.

5. **Ceremony scales with size.** A typo fix gets no PRD. Work is sized XS, S, M or L and the artifacts and gates scale with it. When unsure, pick the smaller size and upgrade if surprises appear. Process that does not earn its place gets skipped.

6. **The user's rules win.** Your CLAUDE.md / AGENTS.md, your stack and your conventions beat superskill, which beats generic defaults.

## Keep passive context small

Every line an agent must read before it does anything is a tax paid on every task. superskill keeps that bill low:

- **One lean entry file.** `SKILL.md` is a router and an operating model: the org chart, sizing, pipeline, how orders work, a playbook index and a red-flags table. Nothing else.
- **Everything else on demand.** 28 playbooks (plus the embedded ui-taste guide), 16 templates and 5 role prompts are opened only when the router points at them. A bug fix reads the debugging and TDD playbooks; it never loads the marketing ones.
- **A short hook.** The plugin's SessionStart hook injects a few lines of reminder, not the skill.
- **Files over memory.** Progress lives in the ledger and in git, not in the conversation, so a `/clear` or compaction costs nothing.

## Taste is a discipline

"Make it look good" is not a requirement an agent can verify. superskill embeds [ui-taste](https://github.com/yigitoo/ui-taste) as the frontend's design judgment: which of 13 UI and motion libraries to use, a motion budget based on how often a user sees something, registers (tool, product, editorial, marketing, expressive), an "AI slop" detector and a ship/no-ship review checklist. The frontend playbook owns architecture, data flow, accessibility and performance; ui-taste owns every visual and motion decision. Neither duplicates the other.

## Marketing starts at discovery

Marketing is usually bolted on at the end: "now write a landing page". By then the product has already been shaped without anyone asking who it is for and what they would use instead. In superskill, positioning starts in phase 1 (Discover) next to the PM's problem framing, because the answer to "who is this for and why is it better than the alternative" changes what gets built. Copy is delivered as a **copy deck** with stable keys that frontend work orders consume - a contract, like the API. And there is one hard rule: no invented logos, testimonials, user counts or metrics. Ever.

## What we borrowed

superskill stands on two excellent MIT-licensed projects. Exact credits are in [NOTICE.md](../NOTICE.md).

From **[obra/superpowers](https://github.com/obra/superpowers)** (Jesse Vincent):
- The "use the skill before you act" entry rules and red-flags rationalization tables.
- Brainstorming as intake: look before you ask, one question at a time, propose 2-3 approaches with a recommendation.
- Plans as files with interfaces and right-sized tasks; subagent-driven execution with a fresh implementer and a fresh reviewer per task, a ledger for compaction recovery, and a capped fix loop.
- The Iron Laws of TDD, systematic debugging and verification-before-completion.

From **[garrytan/gstack](https://github.com/garrytan/gstack)** (Garry Tan):
- Office hours: challenge the premise and find the better product inside the request.
- Multi-lens plan review (CEO/scope, design, engineering, devex) that brings only taste and scope calls to the user, in one approval.
- The review panel with specialist lenses and AUTO-FIX / ASK classification; real-browser QA; the shipping "receipt" in the PR body; canary and retro.
- The destructive-command guard and the ethos of measuring and keeping passive context small.

## What we did differently

- **One skill, not a library of skills.** superpowers and gstack ship many skills or commands that you invoke by name. superskill is one entry point that routes to on-demand playbooks, so you never need to remember which skill applies - the PM decides.
- **A product team, not only an engineering workflow.** PRDs, prioritization, metrics, positioning, copy, SEO, launch and growth are first-class, with the same document-and-gate discipline as the code.
- **Stack-agnostic backend.** Decision matrices and principles (contract-first APIs, RFC 9457 errors, expand/contract migrations, OWASP Top 10:2025 mapped to ASVS 5.0, OpenTelemetry, SLOs, DORA) instead of one blessed stack. TypeScript-leaning examples, but Go, Python, Rust, JVM and Elixir projects are detected and respected.
- **Work orders as the unit of delegation.** A frontmatter schema (`id`, `role`, `status`, `priority`, `size`, `depends_on`) that a zero-dependency script turns into a board, a ready-to-start list and a dependency check.
- **Guard is opt-in.** The destructive-command hook is off by default and asks rather than blocks, so it never surprises a user who did not ask for it.
- **Verified standards.** Versions and standards cited in the playbooks were checked against their sources when written, and the playbooks tell the agent to verify again rather than trust memory.
