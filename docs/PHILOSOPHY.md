# Philosophy

superskill - the studio inside Jarvis - is opinionated. This page explains the opinions, so you can tell when to follow them and when your project should overrule them (it always may - your instructions win over any skill).

## 1. A studio, not a code generator

Software that people use is the product of several jobs: deciding what to build and why, building the parts people see, building the parts they don't, convincing someone it is worth their time, and checking all of it honestly. An AI agent left alone tends to collapse all five into "write code now". It is fast at the wrong thing.

superskill splits the work back into roles - **PM, Frontend, Backend, Marketing, QA/Review** - and gives each its own skills and its own definition of done. Even when one agent plays every role, wearing the hats one at a time changes the questions it asks.

## 2. The PM speaks for your intent

Disciplines do not invent scope. When the frontend wonders whether the form should also collect a name, it does not decide; it asks the PM, and the PM either knows (it is in the PRD) or asks you. This is the single most effective defense against scope creep and against features nobody asked for.

The PM's first job is not to agree with you. Borrowing from gstack's *office hours*, intake looks for the better product inside the request: who is this really for, what has to be true in 30 days, what is the sharpest version. Then it lays out two or three approaches with a recommendation (from superpowers' *brainstorming*) and lets you choose.

## 3. Orders are files

Chat is a terrible place to keep a plan. It scrolls away, it gets compacted, and it cannot be handed to another agent. superskill writes the brief, PRD, contract, ADRs and **work orders** into `docs/superskill/`, committed with your code. Every work order carries its own goal, why, contract, acceptance criteria, out-of-scope list and test plan, so a fresh subagent with no history can execute it - and a human can audit it six months later.

The scratch state of a run (ledger, reports, review packages) lives in a git-ignored `.superskill/`, so the orchestrator can recover after context loss without polluting your repository.

## 4. Contracts before code

Frontend and backend that build against each other's guesses drift, and the drift is discovered at integration, the most expensive moment. superskill freezes an **OpenAPI contract** (plus event schemas and the marketing **copy deck**) at Gate B. From then on the frontend mocks from the contract while the backend implements it, in parallel. Changing a frozen contract is a ruling with a logged cost, not a silent edit.

## 5. Evidence before claims

"Done", "fixed" and "all tests pass" are claims. superskill requires the command that proves the claim to have run, in this session, with its output in the report (superpowers' *verification before completion*). The reviewer does not trust the implementer's report: it reads the diff and re-runs the checks. Release readiness (Gate C) is a checklist of evidence, not a feeling.

Related Iron Laws, each in its own skill:

- **TDD** - no production code without a failing test first.
- **Debugging** - no fix without a root cause; three failed fixes means question the architecture.
- **Verification** - no completion claim without fresh evidence.

## 6. Ceremony must earn its place

Process is a cost. A typo fix with a PRD is theatre; a new product without one is a gamble. Every request is sized **XS / S / M / L** and gets exactly the artifacts and gates its size needs. When unsure between two sizes, pick the smaller and upgrade when surprises appear.

The same principle applies to the skill itself. gstack's ethos says to keep passive context small, measure, and delete what loses. The router `SKILL.md` stays under 600 words because it is injected into every session; the other skills load only when their description matches the task.

## 7. Gates for you, rulings for everything else

You decide at three gates: **A** (is this the right product?), **B** (is this the right design and plan?), **C** (is it ready to release?). Between gates the PM does not stall to ask permission for every ambiguity. It makes a **ruling** - `what - why - cost if wrong` - logs it, and moves on. It still stops for four things: irreversible or destructive actions, security-sensitive actions, publishing/pushing/spending outside the workspace, and plans so broken that every path is a guess.

This is what lets a run go from approved plan to release candidate without you babysitting it, while keeping every judgment call auditable.

## 8. Marketing starts at discovery

Positioning is product strategy: who it is for, what they use today, why this is different. Decided early, it sharpens the PRD and becomes the copy deck the frontend builds the landing page from. Decided at the end, it becomes "Revolutionize your workflow". superskill starts marketing at Discover and lands it at Launch with a plan, a channel list and metrics.

## 9. Boring by default, standards by name

The backend starts with the simplest architecture that meets the PRD's numbers - usually a modular monolith on a well-known database - and documents departures in ADRs. Where an industry standard exists, the skills name the current version instead of inventing a house rule: OWASP Top 10:2025 and ASVS 5.0, OpenAPI 3.1/3.2, RFC 9457 errors, WCAG 2.2 AA, Core Web Vitals, DORA, Conventional Commits, SemVer. Facts are verified against sources, not recalled.

## 10. Taste is part of the job

A product that works but looks generic loses. The frontend discipline embeds [ui-taste](https://github.com/yigitoo/ui-taste): a motion budget, a register for each surface, the right library for each need, and a refusal to ship "AI slop" interfaces. Taste decisions come to you at Gate B as a short list of calls, not as a 40-question survey.

## 11. Reach: the studio in your pocket

Jarvis exists because good process should not require sitting at the terminal. The phone is for intent and decisions - a sentence to start, a tap at each gate, an approval for each risky step; the computer is for the work. The same rules hold: local-first (the daemon binds to loopback, the phone comes in over your tailnet), autonomy between gates, a human on every risk, and one shared Markdown brain so no assistant starts from zero. See [PLAN.md](PLAN.md).

## What superskill is not

- **Not a framework or runtime.** It is Markdown, templates and four small scripts. Nothing runs in your app.
- **Not a replacement for your conventions.** Your CLAUDE.md / AGENTS.md, stack and docs layout win.
- **Not autopilot for irreversible actions.** Deploying, publishing, spending and destructive commands always come back to you.
