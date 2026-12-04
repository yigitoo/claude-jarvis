---
name: writing-prds
description: Use when an approved intake design or discovery brief must become a binding scope document before any contract, plan or code - "write the PRD", "spec this feature", "define requirements", "user stories", "acceptance criteria", M or L work heading to Gate A, or a change to an existing product that needs its scope pinned. Gives full PRD vs PRD-lite, outcome goals with non-goals and anti-goals, vertical user stories with testable Given/When/Then criteria, numeric non-functional requirements, metrics and the Gate A approval message.
---

# Writing PRDs

## Overview

The PRD says **what** we are building, **for whom**, **why**, and **how we will know it worked** - and nothing about how the code does it. After Gate A it is the binding authority: the contract argues from it, work orders link to its sections, reviewers check against it.

**Core principle:** every requirement traces to a goal, every story has acceptance criteria a test can check, and anything not in the PRD is out of scope until the PM adds it.

Phase 2 of the superskill pipeline, ending at **Gate A** (the user approves scope).

## When to use

- **L** -> full PRD. **M** -> PRD-lite. **S/XS** -> no PRD; a 5-10 line brief in chat (`product-intake`).
- After `product-intake` (and `product-discovery` for L). Before any contract, RFC or work order.
- Changing an existing product: write a PRD for the change, not a rewrite of the product.
- A learning or prototype project only gets a PRD if it is M/L and someone other than the author will build on it; otherwise a design doc is enough.

**Do not use** to design APIs or data models (that is `api-design`, `data-modeling`, `backend-architecture` after Gate A), or to plan tasks (`writing-plans`).

## The Iron Law

```
NO CONTRACT, NO WORK ORDER, NO CODE BEFORE GATE A.
Every acceptance criterion is testable. Every requirement traces to a goal.
Anything not written in the PRD is out of scope until the PM adds it.
```

## Full PRD vs PRD-lite

| Section | PRD (L) | PRD-lite (M) |
|---|---|---|
| Summary (problem, who, why now) | 1 paragraph | 2-3 lines |
| Goals / Non-goals / Anti-goals | All three | Goals + non-goals |
| Users and context | Personas, JTBD (from brief) | One line |
| User stories | Grouped by epic, MoSCoW | 3-8 stories |
| Acceptance criteria (Given/When/Then) | Every story | Every story |
| UX notes / flows | Flows, states, sketches | Key states |
| Functional requirements | Numbered FR-n | Inline in stories |
| Non-functional requirements | Perf, security, a11y, privacy, reliability, i18n | Only those that bind |
| Metrics | North Star link, input + guardrail, targets, events | 1 success + 1 guardrail + events |
| Release plan | MVP cut, phases, flags | Single release |
| Dependencies | Yes | If any |
| Risks and mitigations | Table | Top 3 |
| Open questions | Owner + decide-by phase | List |
| Marketing notes | Positioning link, launch tier | Optional |

Create the file: `node ../superskill/scripts/new.mjs prd "<title>"` -> `docs/superskill/prd/<slug>.md` from `../superskill/templates/prd.md`. The template's priorities map Must = P0, Should = P1, Could = P2.

## The process

Create a todo per step.

### 1. Start from the approved design

Pull from `docs/superskill/brief.md` and the intake design: problem, users, chosen approach, premises, success signal. Do not re-litigate decisions the user made; if something must change, flag it in the Gate A message under "Decisions only you can make".

### 2. Goals, non-goals, anti-goals

- **Goals** are outcomes, not features: "Freelancers send their first invoice within 10 minutes of signup", not "build an invoice editor".
- **Non-goals** are plausible things deliberately not done *this time*. Name the tempting extras; this is where scope creep is stopped in advance.
- **Anti-goals** are results that make this a failure even if it ships: "support tickets about billing go up", "clients mark reminders as spam".

### 3. User stories

```
US-3  As a freelancer, I want overdue clients reminded automatically,
      so that I get paid without chasing.                          [Must]  -> Goal G1
```

- **Vertical:** a thin slice a user can see end to end, not "build the reminder table".
- **Independent** where possible; **small** enough for one or two work orders.
- **Traced:** every story names the goal it serves. A story with no goal is scope creep; a goal with no story is a gap.
- Prioritize with `prioritizing-work` (MoSCoW and the MVP cut).

### 4. Acceptance criteria - Given/When/Then

Each story gets criteria a test could check. Cover, at minimum: happy path, empty/zero, invalid input, permission denied, upstream failure, and the edge the user would actually hit.

```gherkin
Scenario: First reminder after due date
  Given an invoice with status "sent" and due date 2026-12-01
  And the client has an email address
  When the daily reminder job runs on 2026-12-04
  Then exactly one reminder email is sent to the client
  And the invoice shows "Reminder 1 sent on 2026-12-04"

Scenario: No reminder for a paid invoice
  Given an invoice that was paid on 2026-12-03
  When the daily reminder job runs on 2026-12-04
  Then no reminder is sent

Scenario: Client without email
  Given an overdue invoice whose client has no email address
  When the daily reminder job runs
  Then no reminder is sent
  And the freelancer sees "Add an email for Acme Ltd to send reminders" on the invoice
```

Rules: concrete values; observable outcomes; one behavior per scenario; no implementation detail ("calls POST /x", "writes to table y" belongs in the contract). These criteria become work-order acceptance criteria and test names verbatim. More patterns and anti-patterns: `references/acceptance-criteria.md`.

### 5. Non-functional requirements - with numbers

Only those that bind, each measurable:

| Area | Bad | Good |
|---|---|---|
| Performance | "fast" | "p95 < 300 ms for list endpoints at 50 rps; LCP <= 2.5 s at p75 on mobile" |
| Availability | "reliable" | "99.9% monthly for the send endpoint; reminders may be delayed up to 1 h, never duplicated" |
| Accessibility | "accessible" | "WCAG 2.2 AA on all new screens; full keyboard path for send" |
| Privacy | "secure" | "client emails are PII: stored in EU region, deleted 30 days after account deletion" |
| Security | "safe" | "only the invoice owner can trigger or view reminders; level per `security-hardening`" |

### 6. Metrics

Per `product-metrics`: which North Star or input metric this moves, the success metric with **baseline, target and date**, at least one **guardrail**, a decision rule, and the events needed to measure them. Instrumentation is scope, not a follow-up - each event gets an acceptance criterion.

### 7. Release plan, dependencies, risks, open questions

- **Release plan:** the MVP cut (from `prioritizing-work`), phases, feature flags.
- **Risks:** pull the riskiest assumptions from the brief.

| Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|
| Reminders land in spam | M | H | SPF/DKIM checked, plain-text part, volume cap | BE |

- **Open questions:** each with an owner and a decide-by phase. None may block Gate A unless it changes scope.

### 8. Self-review before the gate

Run this checklist yourself; fix inline:

- [ ] Every goal has at least one story; every story names its goal.
- [ ] Every story has Given/When/Then including at least one failure path.
- [ ] Non-goals name the tempting extras.
- [ ] Metrics have baseline, target, date, guardrail and events.
- [ ] No implementation detail in stories (endpoints, tables, components).
- [ ] No "TBD", "etc.", "handle errors appropriately", "fast", "intuitive", "user-friendly".
- [ ] Every number has a source or is marked as a stated bet.
- [ ] Length is proportional: a PRD longer than the feature deserves is a smell.

For L, run the builder check from `product-intake` (`../product-intake/references/design-doc.md`) against the PRD.

### 9. Gate A - the user approves scope

Present the PRD with a short cover message:

```
PRD ready: docs/superskill/prd/invoice-reminders.md
- Goals: G1 invoices get paid without manual chasing; G2 no reminder after payment
- MVP (Must): 4 stories   Later: 3 stories (custom schedules, SMS, tone presets)
- Not doing: subscription dunning, SMS, per-client schedules
- Success: late-payment rate 41% -> 25% by 2027-02-01; guardrail: spam complaints < 0.1%
- Calls I made - check these while reading: "mark as paid" button; 3 reminders at +3/+7/+14 days
- Decisions only you can make: none
Approve, or tell me what to change.
```

Gate A passes only on **explicit** approval. Record it: PRD front matter `status: approved`, date; ledger line `Gate A: approved 2026-12-04 - docs/superskill/prd/invoice-reminders.md`. After Gate A, scope changes go through the PM: small clarifications become logged rulings; additions come back to the user.

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Acceptance criteria can be written during implementation" | Then the implementer decides what done means. Write them now. |
| "The user story says it all" | A story is a promise of a conversation. Criteria are its result. |
| "Non-goals are obvious" | Unwritten non-goals come back as scope creep. |
| "Metrics after launch" | Without events in scope there is nothing to measure after launch. |
| "It should be fast and secure" | Unmeasurable. Give numbers or levels. |
| "Let me spec the endpoints here" | The PRD says what and why; the contract says how. |
| "The user is busy; silence is approval" | Gate A is explicit. No approval, no contract. |
| "A long PRD shows rigor" | A PRD longer than the feature hides the decisions. Cut. |

## Red flags - STOP

- A story without acceptance criteria, or with criteria that only cover the happy path.
- An HTTP verb, table name or component name inside a story.
- A goal phrased as a feature.
- A metric without a target date, or with no guardrail.
- You are about to write a contract or work order and the PRD status is not `approved`.

## Quick reference

| Element | Form | Test it |
|---|---|---|
| Goal | Outcome + measure | Could it be true without this feature? Then it is not a feature in disguise. |
| Story | As a / I want / so that + priority + goal | Can a user see it end to end? |
| Criterion | Given / When / Then with concrete values | Could a test assert it exactly? |
| NFR | Area + number + condition | Can a tool or test measure it? |
| Metric | Baseline -> target by date + guardrail + events | Can it be computed on launch day? |

## Integration

- **Before:** `product-intake`, `product-discovery`.
- **Alongside:** `prioritizing-work` (MoSCoW, MVP cut), `product-metrics` (targets, events), `positioning` (marketing notes).
- **After Gate A:** design - `api-design`, `backend-architecture`, `data-modeling`, `frontend-architecture`, `threat-modeling` - then `writing-plans` and `plan-review` (Gate B).
- **Assets:** `../superskill/templates/prd.md`, `../superskill/scripts/new.mjs`.
- **References:** `references/acceptance-criteria.md`.
