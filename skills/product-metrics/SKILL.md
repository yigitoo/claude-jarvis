---
name: product-metrics
description: Use when deciding how to tell whether a product or feature worked, or when reading numbers after launch - "what should we measure", "North Star", "KPIs", "success metric", "activation", "retention", "funnel", "tracking plan", "analytics events", "did the launch work", "metrics went up/down, why", writing the metrics section of a PRD, or a weekly/quarterly metrics review. Gives the metric stack (North Star, inputs, feature metrics, guardrails), HEART and AARRR, baselines-targets-dates-decision rules, an instrumentation plan with owned events and tests, and the review cadence that turns numbers into iterate/expand/hold/kill decisions.
---

# Product Metrics

## Overview

Decide what success means **before** building, make it measurable on launch day, then check honestly. Metrics are scope: their events get work orders and tests, not "we'll add analytics later".

**Core principle:** a metric is only useful if it has a baseline, a target, a date, a guardrail, a decision it drives, and events that compute it.

## When to use

- Writing a PRD (`writing-prds`): every M/L PRD has a success metric with baseline, target and date, at least one guardrail, and its events.
- A new product: choose the North Star and input metrics once; revisit quarterly.
- After launch (`shipping-releases` Learn phase): metrics reviews and iterate / expand / hold / kill decisions.
- Growth work: the instrumentation plan feeds `growth-experiments`.
- Explaining a movement: "signups dropped 30% this week - why?" (with `data-analysis`).

**Do not use** for engineering health targets on individuals, or for system SLOs (that is `operations-sre`; DORA is covered there and reviewed in the retro).

## The Iron Law

```
NO SUCCESS METRIC WITHOUT A BASELINE, A TARGET, A DATE, A GUARDRAIL,
A DECISION RULE, AND THE EVENTS THAT MEASURE IT IN SCOPE.
A metric nobody can compute on launch day is a wish.
```

## The metric stack

```
North Star (1)        value users get; leading indicator of the business
   ^
Input metrics (3-5)   levers teams can move this quarter
   ^
Feature metrics       what this PRD changes (HEART category or funnel step)
   +
Guardrails (2-4)      must not get worse while we push the others
```

### North Star

One metric that captures the value users get and predicts long-term business results. Properties: reflects user value (not only revenue), leading (moves before revenue), measurable weekly, understood by everyone, hard to game.

| Product | Possible North Star |
|---|---|
| Invoicing for freelancers | Invoices paid per week through the product |
| Team chat | Weekly active teams sending messages |
| Developer API | Weekly successful API calls from active integrations |
| Marketplace | Weekly completed transactions |
| Learning tool (e.g. accounting course companion) | Weekly practice problems solved correctly by active learners |

Avoid as North Star: total signups, page views, downloads, registered users - they grow while value shrinks.

### Input metrics

Decompose the North Star into 3-5 levers. For "invoices paid per week": new active freelancers (breadth), invoices sent per active freelancer (depth), share of invoices paid within 30 days (efficiency), freelancers active 8 weeks after signup (retention). Every PRD names the input it moves.

### Guardrails

Bounded metrics that must not worsen: error rate, p95 latency, support tickets per 1,000 users, unsubscribe or complaint rate, churn, refund rate, accessibility issues, cost per active user. Each has a threshold that triggers rollback or a stop-and-discuss.

## Frameworks (details and examples: `references/frameworks.md`)

- **HEART** (Google): Happiness, Engagement, Adoption, Retention, Task success - pick only the categories that matter, then Goals -> Signals -> Metrics.
- **AARRR** (Dave McClure's pirate metrics): Acquisition, Activation, Retention, Referral, Revenue - the product-wide funnel shared with marketing.
- **Activation** deserves a precise definition early: the first moment of real value ("sent a first invoice within 24 h of signup"), validated by checking it predicts retention.

```
Goal:   Freelancers send invoices without help
Signal: They finish the send flow on the first attempt
Metric: Send completion rate (sends / send-flow starts) >= 85% by 2027-01-15
```

## The process (per PRD)

Create a todo per step.

1. **Link to the stack** - which North Star input does this feature move?
2. **Pick feature metrics** - 1-2 HEART categories or one funnel step. Not five.
3. **Baseline** - current value with the query that produced it; or a comparable proxy; or "unknown - first two weeks establish it" with the date.
4. **Target with a date and a source** - past improvements, a cited benchmark, or a stated bet ("bet: halve late payments"). Never an invented industry average.
5. **Guardrail(s)** with thresholds.
6. **Decision rule, written up front** - "If late-payment rate is not below 33% by 2027-01-15, we revisit reminder timing before building custom schedules."
7. **Instrumentation plan** - events, triggers, properties, source, owning work order, a test per event (`references/instrumentation.md`).
8. **Review dates** in the PRD: launch +1 day, +2-4 weeks.

Result block for the PRD:

```markdown
## Metrics
Moves: North Star input "share of invoices paid within 30 days".
Success: late-payment rate (paid after due date / paid) 41% -> 25% by 2027-02-01
  (baseline: invoices table, last 90 days, query in docs/superskill/prd/invoice-reminders.md#queries; target: stated bet)
Guardrail: reminder spam complaints < 0.1% of reminders sent; unsubscribe < 0.5%.
Decision rule: < 33% by 2027-01-15 -> revisit timing before Later items.
Events: reminder_sent (server, WO-0002), invoice_paid (server, WO-0003), reminder_link_clicked (server redirect, WO-0002).
Reviews: 2026-12-05 (events arriving), 2026-12-18, 2027-01-15.
```

## Worked example - good vs bad

<Bad>
"Success metrics: user engagement, customer satisfaction, increased revenue. We'll track usage with analytics and review after launch."
No North Star link, no baseline, no target, no date, no guardrail, no events, no decision rule. Any outcome can be called success.
</Bad>

<Good>
The "Metrics" block above: one input metric it moves, a baseline with its query, a target with a date and a stated source, two guardrails with thresholds, a decision rule written before launch, three server-side events each owned by a work order, and review dates.
</Good>

And in a review two weeks later:

<Bad>
"Late payments are down 8 points - the reminders are working!"
</Bad>

<Good>
"Late-payment rate 33% (from 41%) on 150 paid invoices, +/- about 7.5 points. Users with reminders on: 29%; comparable users with reminders off: 40%, same signup months. No pricing or onboarding change shipped in the window; December month-end is in the window for both groups. Suggestive, not conclusive. Decision: continue, re-check on 2027-01-15 against the 33% rule."
</Good>

## Experiments and causality

- State the minimum detectable effect and the sample needed **before** starting; if traffic cannot reach it, use qualitative evidence instead of pretending a test is significant (`growth-experiments` does the power math).
- "Up 12% because the feature shipped" needs a check that nothing else changed: seasonality, a campaign, a pricing change, a tracking bug, a bot spike, a mix shift between segments.
- Compare cohorts (users who got the feature vs similar users who did not), not just before vs after.
- Details: `references/reading-results.md`.

## Review cadence

| Cadence | What | Output |
|---|---|---|
| Launch day + 1 | Events arriving, guardrails, canary | Go / roll back |
| Weekly | North Star, inputs, guardrails; anomalies explained | One line in the status report |
| 2-4 weeks after launch | Feature metrics vs PRD target; cohort view; qualitative feedback | Iterate / expand / hold / kill |
| Quarterly | Is the North Star still right? Is the input tree still valid? | Updated tree; roadmap via `prioritizing-work` |

Every review states: the number, the change, the most likely cause **with evidence**, and the decision. Write the decision and its reason into the PRD's results section or the retro. Tabular or chart results in Jarvis tasks go to the user's screen with `show_artifact` (`jarvis-mode`).

## Common rationalizations

| Excuse | Reality |
|---|---|
| "We'll add analytics after launch" | Then launch teaches you nothing. Events are scope. |
| "Our North Star is signups" | Signups grow while value shrinks. Measure delivered value. |
| "Track everything, decide later" | Unowned events rot and leak data. Track what a decision needs. |
| "The metric went up, the feature worked" | Check other causes and guardrails first. |
| "Industry benchmark is 40%" | Cite it or do not use it. |
| "Let's A/B test it" (200 users a week) | Underpowered tests produce noise. Use qualitative evidence. |
| "We'll decide what counts as success when we see the data" | Then any result counts as success. Write the rule first. |
| "Ship velocity per developer as a KPI" | Delivery metrics describe the system, not individuals. |

## Red flags - STOP

- A target without a date, or a date without a baseline plan.
- An event with no owning work order or no test.
- A client-side event for a business-critical action (payments, sends).
- Raw PII (emails, names) in event properties.
- A metrics review that reports a number without a cause or a decision.

## Quick reference

| Need | Use |
|---|---|
| One number for the product | North Star |
| What this team moves this quarter | Input metrics |
| What this feature changes | HEART category or funnel step |
| What must not break | Guardrails with thresholds |
| Is the new user getting value | Activation, defined precisely |
| Is it a real effect | Cohort comparison, pre-registered rule, MDE check |

## Integration

- **Before / alongside:** `product-discovery` (success signal), `writing-prds` (metrics section).
- **After:** `writing-plans` (event work orders), `shipping-releases` (Gate C event check, Learn, retro), `prioritizing-work` (next bets).
- **Related:** `growth-experiments` (AARRR, A/B tests, UTM conventions), `data-analysis` (queries, cohort analysis), `operations-sre` (SLOs, DORA), `explaining-visually` (charts).
- **Assets:** `../superskill/templates/status-report.md`, `../superskill/templates/retro.md`.
- **References:** `references/frameworks.md`, `references/instrumentation.md`, `references/reading-results.md`.
