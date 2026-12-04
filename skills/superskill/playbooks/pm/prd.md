# PM: Product Requirements Document (PRD)

Write the document that defines *what* we build and *how we will know it worked*, precisely enough that frontend, backend, and marketing can each work from it without asking the user again. Approval of the PRD is **Gate A**.

## When to use

- Size M: **PRD-lite** (one page: problem, goals, non-goals, stories with acceptance, metrics).
- Size L: **full PRD** (every section below).
- S/XS: no PRD; the brief or the work order carries the acceptance criteria.

## The Iron Law

```
EVERY REQUIREMENT IS TESTABLE, AND EVERY GOAL HAS A METRIC.
```

"Fast", "intuitive", "secure" are not requirements. "p95 search response under 300 ms at 50 rps", "a first-time user completes signup in under 2 minutes without help", "passes the security checklist in ../backend/security.md" are.

## Process

1. **Start from intake + discovery.** Re-read `brief.md` and discovery notes. The PRD must not contradict an approved decision; if it needs to, raise it.
2. **Create the file:** `node <skill-dir>/scripts/new.mjs prd "<title>"` -> `docs/superskill/prd/<slug>.md` (template: `../../templates/prd.md`).
3. **Write in this order** - problem and goals first, solution second. A PRD that starts with screens is a design doc in disguise.
4. **Draft stories and acceptance criteria** (below). Each story gets an ID (`S1`, `S2`...) that work orders and tests reference.
5. **Define metrics** with `metrics.md`: one primary success metric, 1-3 guardrails, and the analytics events needed to measure them.
6. **Prioritize scope** with `prioritization.md` (MoSCoW for the release; RICE across candidate features if there are many).
7. **Builder check (L).** Read the PRD as the engineer and designer who will build it - or dispatch a fresh subagent to do so - and list every question it leaves open. Sort them: *answered already* (add the answer), *minor* (decide it, mark "PM call"), *the user's* (ask them all in one message, most important first).
8. **Gate A.** Present the PRD with the list of PM calls and ask the user to approve. Record approval (date, any changes) in the PRD's Status line.

## PRD sections

| Section | Content | PRD-lite |
|---|---|---|
| Status | Draft / In review / Approved (date) / Shipped; owner; links | yes |
| Problem | Who, what pain, evidence, why now | yes |
| Goals | Outcomes with metrics and targets | yes |
| Non-goals | What we deliberately will not do this release | yes |
| Anti-goals | Ways it could "work" and still fail (e.g. "growth via dark patterns") | optional |
| Users & JTBD | Primary/secondary users, job statements | short |
| User stories | `S1: As a <user>, I want <capability>, so that <outcome>` + acceptance | yes |
| UX notes | Key flows, states (empty, loading, error, success), content needs | short |
| Functional requirements | Numbered `FR-1...` beyond the stories (rules, limits, permissions) | if needed |
| Non-functional requirements | Performance, availability, security, privacy, a11y (WCAG 2.2 AA), i18n, compliance | yes |
| Data & integrations | Entities, retention, third parties, migration of existing data | if needed |
| Analytics | Events and properties needed for the metrics | yes |
| Release plan | Phases, flags, rollout, launch tier (with Marketing) | short |
| Risks & open questions | With owner and due point (which gate) | yes |
| Out of scope / later | Explicit parking lot | yes |

## Writing acceptance criteria

Use Given / When / Then, one behavior per criterion, concrete values:

```
S3: As a workspace admin, I want to invite teammates by email, so that they can join without asking me for a link.
  AC1 Given I am an admin, When I submit a valid email, Then an invite is sent and appears as "Pending" in the members list.
  AC2 Given the email already belongs to a member, When I submit it, Then I see "Already a member" and no invite is sent.
  AC3 Given I am not an admin, When I open Members, Then the invite form is not shown and POST /invites returns 403.
  AC4 Given 20 invites sent in the last hour, When I submit another, Then I see the rate-limit message and the API returns 429 with a Problem Details body.
```

Rules:
- Cover the happy path, the main error paths, permissions, and limits. Empty and loading states for UI stories.
- Name observable outcomes (what the user sees, what the API returns), not implementation.
- If a criterion needs a number you do not have, it is an open question, not a vague word.

## Non-functional defaults

Unless the user or project sets others, propose these and let the user adjust:

- **Accessibility:** WCAG 2.2 AA (`../frontend/frontend.md`).
- **Web performance:** Core Web Vitals "good" at p75 (`../frontend/frontend.md` has the thresholds).
- **API:** p95 latency budget per endpoint class; errors as RFC 9457 Problem Details (`../backend/api-design.md`).
- **Security:** `../backend/security.md` checklist (OWASP Top 10:2025, ASVS 5.0 level chosen per product).
- **Availability:** an SLO per user journey (`../backend/operations.md`), not "99.99%" by reflex.
- **Privacy:** data minimization, retention period, deletion path.

## Checklist (Gate A)

- [ ] Problem with evidence; goals each have a metric and target
- [ ] Non-goals written; out-of-scope parking lot exists
- [ ] Every story has an ID and Given/When/Then criteria incl. errors and permissions
- [ ] NFRs stated with numbers (perf, a11y, security, availability, privacy)
- [ ] Analytics events listed for each metric
- [ ] Scope prioritized (MoSCoW) and fits the size
- [ ] Builder check done; PM calls listed; user questions asked in one batch
- [ ] User approved; Status line updated

## Red flags

| Thought | Reality |
|---|---|
| "I'll describe the screens first" | Problem and goals first. Screens are a design output. |
| "Acceptance criteria can come later" | Work orders are cut from them. No criteria, no plan. |
| "The metric is 'users like it'" | Pick an observable behavior with a target. |
| "Non-goals are obvious" | Unwritten non-goals become scope creep in week two. |
| "I'll ask the user each open question as it comes up" | Batch them. One message, most important first. |
| "Approved in chat is enough" | Record approval in the document. The doc outlives the chat. |

## Outputs

- `docs/superskill/prd/<slug>.md` with Status: Approved.
- Story IDs referenced by contracts, work orders, tests, and release notes.

## Links

- Previous: [intake.md](intake.md), [discovery.md](discovery.md)
- With: [metrics.md](metrics.md), [prioritization.md](prioritization.md)
- Next: design phase ([../backend/api-design.md](../backend/api-design.md), [../frontend/frontend.md](../frontend/frontend.md)), then [plan-review.md](plan-review.md) and [planning.md](planning.md)
- Template: [../../templates/prd.md](../../templates/prd.md)
