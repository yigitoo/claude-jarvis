# Metrics - decide what success means before you build, then check

The PM defines how we will know a product or feature worked: one North Star, the input metrics that drive it, guardrails that must not break, and the events that make them measurable. Metrics are scope - they get work orders, not a "we'll add analytics later".

## Purpose / When to use

- Writing a PRD (Define): every M/L PRD has a success metric with target and date plus at least one guardrail (`playbooks/pm/prd.md`).
- Setting up a new product: choose the North Star and input metrics once, revisit quarterly.
- Learn phase after launch: metrics review, decide iterate / expand / hold / kill (`playbooks/pm/delivery.md`).
- Growth work: the instrumentation plan here feeds `playbooks/marketing/growth.md`.

## Iron Law

```
NO SUCCESS METRIC WITHOUT A BASELINE, A TARGET, A DATE, A GUARDRAIL,
AND THE EVENTS THAT MEASURE IT IN SCOPE.
A metric nobody can compute on launch day is a wish.
```

## The metric stack

```
North Star (1)         value delivered to users, leading indicator of the business
  ^
Input metrics (3-5)    levers teams can move this quarter
  ^
Feature metrics        what this PRD changes (HEART / funnel step)
  +
Guardrails (2-4)       must not get worse while we push the others
```

### North Star

One metric that captures the value users get, which predicts long-term business results.

Good North Star properties: reflects user value (not just revenue), leading (moves before revenue does), measurable weekly, understandable by everyone, hard to game.

| Product | Possible North Star |
|---|---|
| Invoicing for freelancers | Invoices paid per week through the product |
| Team chat | Weekly active teams sending messages |
| Developer API | Weekly successful API calls from active integrations |
| Marketplace | Weekly completed transactions |

Avoid: total signups, page views, downloads, registered users - they grow while value can shrink.

### Input metrics

Break the North Star into 3-5 levers, e.g. for "invoices paid per week": new active freelancers (breadth), invoices sent per active freelancer (depth), share of sent invoices paid within 30 days (efficiency), freelancers active 8 weeks after signup (retention). Each PRD should name which input it moves.

### Guardrails

Metrics that must stay within bounds while you push the others: error rate, p95 latency, support tickets per 1000 users, unsubscribe/complaint rate, churn, refund rate, accessibility issues, cost per active user. Each has a threshold that triggers a rollback or a stop discussion.

## Frameworks for feature and funnel metrics

### HEART (user experience, from Google)

Pick only the categories that matter for this feature; run Goals -> Signals -> Metrics for each:

| Category | Question | Example metric |
|---|---|---|
| Happiness | Do users like it? | CSAT after first send; NPS-style survey response |
| Engagement | How much do they use it? | Invoices sent per active user per week |
| Adoption | Do new users / new features get used? | Share of active users who used "send" in first 7 days |
| Retention | Do they come back? | Week-4 retention of users who sent an invoice |
| Task success | Can they do it well? | Send completion rate, time to first send, error rate |

```
Goal:   Freelancers send invoices without help
Signal: They finish the send flow on first attempt
Metric: Send completion rate (sends / send-flow starts) >= 85% by <date>
```

### AARRR (pirate metrics, Dave McClure)

The product-wide funnel; Marketing owns acquisition, PM and Marketing share the rest (`playbooks/marketing/growth.md`):

| Stage | Question | Example |
|---|---|---|
| Acquisition | Do people arrive? | Visitors by channel, signup rate |
| Activation | Do they reach the first moment of value? | Share of signups who send a first invoice within 24h |
| Retention | Do they come back? | Weekly cohort retention curves |
| Referral | Do they bring others? | Invites sent per active user, viral coefficient |
| Revenue | Do they pay? | Conversion to paid, ARPU, expansion |

Define **activation** precisely and early - it is usually the highest-leverage metric for a new product.

## Setting targets

1. Get the baseline (current value, or a comparable proxy, or "unknown - first two weeks establish it").
2. Set a target with a date and say where the number comes from (past improvements, benchmark with a cited source, or a stated bet). Do not invent industry benchmarks.
3. Define the decision rule up front: "If activation < 30% by <date>, we revisit onboarding before building teams."
4. For experiments, state the minimum detectable effect and sample size needed; if traffic cannot reach it, use qualitative evidence instead of pretending a test is significant.

## Instrumentation plan

Part of the PRD and its work orders. One table per feature, kept with the PRD or in `docs/superskill/marketing/tracking-plan.md` (shared with growth):

| Event | Trigger (exact) | Properties | Source (client/server) | Metric it feeds | Owner WO |
|---|---|---|---|---|---|
| `invoice_sent` | Server confirms send succeeded | invoice_id, amount_bucket, client_count, first_send (bool) | server | Engagement, North Star input | WO-0003 |
| `send_flow_started` | User opens send dialog | invoice_id | client | Task success | WO-0004 |

Rules:
- Naming: one convention, e.g. `object_action` in snake_case, past tense. Never rename live events without a migration.
- Business-critical events fire **server-side** (ad blockers and retries skew client events).
- Properties: IDs and buckets, not raw PII. Respect consent and the privacy notes in the PRD.
- Every event has an acceptance criterion and a test ("Given a successful send, then exactly one `invoice_sent` is recorded").
- UTM and attribution conventions live in `playbooks/marketing/growth.md`.
- Gate C checks events actually arrive (`playbooks/pm/delivery.md`).

## Delivery metrics (engineering health)

Product metrics say whether we built the right thing; delivery metrics say whether the team ships safely. Use DORA's five metrics - deployment frequency, change lead time, failed deployment recovery time, change failure rate, deployment rework rate - as defined and tracked in `playbooks/backend/operations.md`. The PM reviews them in the retro, not as targets for individuals.

## Review cadence and the Learn phase

| Cadence | What | Output |
|---|---|---|
| Launch day + 1 | Events arriving, guardrails, canary | Go / roll back |
| Weekly | North Star, inputs, guardrails; anomalies explained | One-line status in `templates/status-report.md` |
| 2-4 weeks after a launch | Feature metrics vs PRD target; cohort view; qualitative feedback | Decision: iterate / expand / hold / kill |
| Quarterly | Is the North Star still right? Input metric tree still valid? | Updated metric tree; roadmap via `playbooks/pm/prioritization.md` |

In each review: state the number, the change, the most likely cause (with evidence), and the decision. "Up 12% because the onboarding change shipped" needs a check that nothing else changed (seasonality, a campaign, a tracking bug). Write the decision and its reason into the PRD's results section or the retro.

## Red flags

| Thought | Reality |
|---|---|
| "We'll add analytics after launch" | Then launch teaches you nothing. Events are scope. |
| "Our North Star is signups" | Signups grow while value shrinks. Measure delivered value. |
| "Track everything, decide later" | Unnamed events nobody owns rot. Track what a decision needs. |
| "The metric went up, the feature worked" | Check for other causes and guardrails first. |
| "Industry benchmark is 40%" | Cite it or do not use it. |
| "Let's A/B test it" (200 users/week) | Underpowered tests produce noise. Use qualitative evidence. |
| "Ship velocity per developer as a KPI" | Delivery metrics describe the system; they are not individual targets. |

## Outputs

- North Star, input metric tree, guardrails (in `docs/superskill/brief.md` or a metrics section of the PRD)
- Per-PRD success metric, target, date, decision rule
- Instrumentation plan with owning work orders and tests
- Metrics reviews and Learn-phase decisions recorded in PRD results / retro

## Related

- `playbooks/pm/prd.md` - where metrics are committed
- `playbooks/pm/delivery.md` - Gate C event checks, post-launch, retro
- `playbooks/pm/prioritization.md` - what to do with what you learned
- `playbooks/marketing/growth.md` - AARRR funnel, experiments, UTM, lifecycle
- `playbooks/backend/operations.md` - DORA, SLOs, observability
- `templates/status-report.md`, `templates/retro.md`
