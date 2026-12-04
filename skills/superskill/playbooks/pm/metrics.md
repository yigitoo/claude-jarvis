# PM: Metrics

Decide how we will know the product works - for users, for the business, and for the team that builds it - and make sure the data to answer that exists on launch day.

## When to use

- Writing a PRD's Goals and Analytics sections (`prd.md`).
- Defining a North Star for a new product.
- Post-launch review and retros (`delivery.md`).
- Any "is it working?" / "what should we measure?" question.

## The Iron Law

```
NO GOAL WITHOUT A METRIC, A TARGET, A BASELINE (OR "NEW"), AND THE EVENT THAT MEASURES IT.
```

If the event is not instrumented before launch, you will not get the data after.

## Three layers

| Layer | Framework | Question |
|---|---|---|
| Product strategy | **North Star** + input metrics | What single outcome captures the value users get? |
| Experience | **HEART** (Google) | Is the experience good for users? |
| Funnel / business | **AARRR** (pirate metrics) | Where do users drop out of the lifecycle? |
| Delivery | **DORA** | How well does the team ship? |

### North Star

- One metric that reflects **value delivered to users** and predicts long-term business results. Examples: "weekly active teams that completed a shared task", "nights booked", "messages read".
- Not revenue (lagging), not signups (vanity), not page views.
- Break it into 3-5 **input metrics** the team can move directly (e.g. activation rate, weekly tasks per active team, invite acceptance rate). Features should target an input metric.

### HEART (per feature)

| Dimension | Example signal | Example metric |
|---|---|---|
| Happiness | survey, rating | CSAT, NPS among active users |
| Engagement | depth/frequency of use | actions per user per week |
| Adoption | new users of a feature | % of active users who used it in 7 days |
| Retention | users coming back | week-4 retention of adopters |
| Task success | efficiency, errors | completion rate, time on task, error rate |

Use **Goals -> Signals -> Metrics**: write the goal in words, the user behavior that signals it, then the number.

### AARRR (lifecycle)

**Acquisition** (visits by channel, signups) -> **Activation** (reached the "aha" moment - define it as a concrete event within a time window, e.g. "created first project and invited a teammate within 3 days") -> **Retention** (cohort retention curves) -> **Referral** (invites sent/accepted, viral coefficient) -> **Revenue** (conversion to paid, ARPA, churn). Marketing owns acquisition experiments and lifecycle (`../marketing/growth.md`); PM owns the definitions.

### DORA (delivery health)

DORA's five software delivery metrics:

- **Throughput:** change lead time (commit to production), deployment frequency, failed deployment recovery time.
- **Instability:** change fail rate (deploys needing immediate intervention), deployment rework rate (unplanned deploys caused by a production incident).

Use them in retros as trends for the team, never as targets for individuals. Source: dora.dev.

## Defining a metric

Write each one fully - ambiguity here causes arguments later:

```
Name:        Activation rate
Definition:  % of new workspaces that create >=1 project AND invite >=1 teammate within 3 days of signup
Formula:     activated_workspaces / new_workspaces (cohort by signup week)
Events:      workspace_created, project_created, invite_accepted
Baseline:    new (no data)   Target: 35% by week 6 after launch
Guardrails:  support tickets per new workspace <= baseline; p95 signup time < 2 min
Owner:       PM     Review cadence: weekly
```

- **Primary metric:** one per feature/release.
- **Guardrails:** 1-3 things that must not get worse (performance, errors, support load, unsubscribes, refunds).
- **Leading vs lagging:** pair a lagging outcome (retention) with a leading one you can see in days (activation).
- **Counter-metrics:** if you optimize X, what could game it? Measure that too.

## Analytics event taxonomy

Agree on names before anyone instruments (Marketing and FE/BE share this - see `../marketing/growth.md`):

- Event names: `object_action` in past tense, snake_case: `project_created`, `invite_sent`, `checkout_completed`.
- Properties: snake_case, typed, documented; include `plan`, `source`, ids (never raw PII like emails in analytics).
- One tracking plan table in the PRD: `event | trigger (exact UI/API moment) | properties | owner WO`.
- Server-side events for anything money- or security-related; client events for UI behavior.
- Respect consent and privacy law in the user's markets; analytics opt-in/opt-out is a requirement, not polish.

## Experiments

When a change can be A/B tested: write the hypothesis ("Because [evidence], we believe [change] will move [metric] by [amount] for [segment]"), the primary metric, guardrails, minimum detectable effect, sample size/duration estimate, and the decision rule **before** starting. Do not peek and stop early on a good day. Small products often lack traffic for significance: prefer qualitative tests and before/after cohorts, and say so.

## Reviewing results

- Compare to target and baseline; segment by cohort, plan, and channel before concluding.
- Check the instrumentation first when a number looks surprising (did the event change?).
- Write the conclusion as a decision: keep, iterate, roll back, or kill - and update Now/Next/Later (`prioritization.md`).

## Checklist

- [ ] North Star and inputs exist (product level)
- [ ] Each PRD goal: metric definition, baseline, target, guardrails, owner
- [ ] Tracking plan: events, triggers, properties, owning WO
- [ ] Instrumentation verified before launch (Gate C)
- [ ] Review date set; result written as a decision

## Red flags

| Thought | Reality |
|---|---|
| "We'll add analytics after launch" | Then launch week's data is gone forever. |
| "Signups went up, it worked" | Vanity metric. Did activation and retention move? |
| "Let's track everything" | Track what answers a decision. Noise hides signal. |
| "Rank engineers by deployment frequency" | DORA measures systems, not people. |
| "The test is winning, stop it now" | Peeking inflates false positives. Use the pre-set rule. |
| "Put the user's email in the event" | PII in analytics is a privacy incident. Use ids. |

## Outputs

- Metric definitions and tracking plan in the PRD; North Star in the brief; results and decisions in retros.

## Links

- [prd.md](prd.md), [delivery.md](delivery.md), [prioritization.md](prioritization.md), [discovery.md](discovery.md)
- [../marketing/growth.md](../marketing/growth.md), [../backend/operations.md](../backend/operations.md)
- Template: [../../templates/retro.md](../../templates/retro.md)
