# PRD - define what we are building and how we will know it worked

Phase 2 of the pipeline, ending at **Gate A** (the user approves scope). The PRD is the binding authority for everything downstream: the contract argues from it, work orders link to its sections, reviewers check against it.

## Purpose / When to use

- **L** -> full PRD. **M** -> PRD-lite. **S/XS** -> no PRD (a 5-10 line brief in chat).
- After intake (and discovery for L). Before any contract, RFC or work order.
- Updating an existing product: write a PRD for the change, not a rewrite of the product.

## Iron Law

```
NO CONTRACT, NO WORK ORDER, NO CODE BEFORE GATE A.
Every acceptance criterion is testable. Every requirement traces to a goal.
Anything not written in the PRD is out of scope until the PM adds it.
```

## Full PRD vs PRD-lite

| Section | PRD (L) | PRD-lite (M) |
|---|---|---|
| Summary (problem, who, why now) | 1 paragraph | 2-3 lines |
| Goals / Non-goals / Anti-goals | Yes | Goals + non-goals |
| Users and context | Personas, JTBD (from brief) | One line |
| User stories | Grouped by epic, prioritized (MoSCoW) | 3-8 stories |
| Acceptance criteria (Given/When/Then) | Every story | Every story |
| UX notes / flows | Flows, states, sketches | Key states |
| Functional requirements | Numbered | Inline in stories |
| Non-functional requirements | Perf, security, a11y, privacy, reliability | Only those that bind |
| Metrics | North Star link, input + guardrail metrics, targets | 1 success + 1 guardrail |
| Release plan / milestones | MVP cut, phases, flags | Single release |
| Dependencies | Yes | If any |
| Risks and mitigations | Table | Top 3 |
| Open questions | Owner + due | List |
| Marketing notes | Positioning link, launch tier | Optional |

Create the file: `node <skill-dir>/scripts/new.mjs prd "<title>"` -> `docs/superskill/prd/<slug>.md` from `templates/prd.md`.

## Process

### 1. Start from the approved design

Pull from `docs/superskill/brief.md` and the intake design: problem, users, chosen approach, premises. Do not re-litigate what the user already decided; if something must change, flag it at Gate A.

### 2. Goals, non-goals, anti-goals

- **Goals**: outcomes, not features. "Freelancers send their first invoice within 10 minutes of signup", not "build an invoice editor".
- **Non-goals**: plausible things we are deliberately not doing *this time*. Name them; this is where scope creep is stopped in advance.
- **Anti-goals**: results that would make this a failure even if it ships (e.g. "support tickets about billing go up").

### 3. User stories

```
As a <user>, I want <capability>, so that <outcome>.     [Must | Should | Could]
```

Keep stories vertical (a thin slice a user can see), independent where possible, and small enough to fit one or two work orders. Use `playbooks/pm/prioritization.md` for MoSCoW and the MVP cut.

### 4. Acceptance criteria - Given/When/Then

Each story gets criteria a test could check. Cover the happy path, empty/zero, invalid input, permission denied, upstream failure, and the edge the user would actually hit.

```gherkin
Scenario: Send invoice to a client with an email
  Given a draft invoice with at least one line item and a client email
  When the user clicks "Send"
  Then the invoice status becomes "sent"
  And the client receives an email with a link to the invoice within 1 minute

Scenario: Send blocked without a client email
  Given a draft invoice whose client has no email
  When the user clicks "Send"
  Then sending is refused with the message "Add a client email to send this invoice"
  And the invoice stays "draft"
```

Rules: concrete values, observable outcomes, no implementation detail ("calls POST /x" belongs in the contract, not here), one behavior per scenario. These criteria become work-order acceptance criteria and test names verbatim.

### 5. Non-functional requirements

Only the ones that bind, with numbers: latency (p95), availability/SLO, data retention, privacy (PII fields, regions), security level (`playbooks/backend/security.md`), accessibility (WCAG 2.2 AA by default), browser/device support, i18n. "Fast" is not a requirement; "p95 < 300 ms for list endpoints at 50 rps" is.

### 6. Metrics

Link to `playbooks/pm/metrics.md`: which North Star or input metric this moves, the success metric with target and date, at least one guardrail metric, and the events needed to measure them (instrumentation is part of scope, not a follow-up).

### 7. Risks and open questions

| Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|

Pull the riskiest assumptions from the brief. Every open question has an owner and a "decide by" phase; none may block Gate A unless it changes scope.

### 8. Self-review before the gate

- Every goal has at least one story; every story traces to a goal.
- Every story has Given/When/Then criteria including at least one failure path.
- Non-goals name the tempting extras.
- Metrics have targets, dates, and a guardrail.
- No implementation detail leaked into stories (that belongs in RFC/contract).
- No "TBD", "etc.", "handle errors appropriately", "fast", "intuitive".
- Length is proportional: a PRD longer than the feature deserves is a smell.

For L, run the builder check from `playbooks/pm/intake.md` step 6 against the PRD.

## Gate A - the user approves scope

Present the PRD with a short cover message:

```
PRD ready: docs/superskill/prd/<slug>.md
- Goals: <1 line each>
- MVP (Must): <n stories>   Later: <n stories>
- Not doing: <top non-goals>
- Success: <metric + target + date>; guardrail: <metric>
- Calls I made for you: <list> - check these while reading
- Decisions only you can make: <list, most important first, or "none">
Approve, or tell me what to change.
```

Gate A passes only on explicit approval. Record it in the PRD front matter (`status: approved`, date) and in `.superskill/ledger.md`. After Gate A, changes to scope go through the PM: small ones become logged rulings, scope additions come back to the user.

Next: Design (`playbooks/backend/api-design.md`, `playbooks/backend/architecture.md`, `playbooks/frontend/frontend.md`) -> Gate B -> `playbooks/pm/planning.md`.

## Red flags

| Thought | Reality |
|---|---|
| "Acceptance criteria can be written during implementation" | Then the implementer decides what done means. Write them now. |
| "The user story says it all" | A story is a promise to have a conversation. Criteria are the conversation's result. |
| "Non-goals are obvious" | Unwritten non-goals come back as scope creep. Write them. |
| "Metrics after launch" | Without events in scope, there is nothing to measure after launch. |
| "It should be fast and secure" | Unmeasurable. Give numbers or levels. |
| "Let me spec the endpoints in the PRD" | The PRD says what and why; the contract says how. |
| "The user is busy, I'll treat silence as approval" | Gate A is explicit approval. No approval, no contract. |

## Outputs

- `docs/superskill/prd/<slug>.md` with `status: approved`
- Ledger line: `Gate A: approved <date> - <prd path>`
- Inputs for Design (contract, RFC/ADRs) and for metrics instrumentation

## Related

- `playbooks/pm/intake.md`, `playbooks/pm/discovery.md` - inputs
- `playbooks/pm/prioritization.md` - MoSCoW and MVP cut
- `playbooks/pm/metrics.md` - success and guardrail metrics
- `playbooks/pm/plan-review.md` - multi-lens review at Gate B
- `playbooks/backend/api-design.md` - contract that implements the PRD
- `templates/prd.md`
