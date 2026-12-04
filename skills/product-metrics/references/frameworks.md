# Metric frameworks - HEART, AARRR, activation, metric trees

Part of `product-metrics`.

## HEART (Google, Rodden, Hutchinson and Fu, 2010)

A user-experience framework. Pick only the categories that matter for this feature, then for each run **Goals -> Signals -> Metrics**.

| Category | Question | Example metric |
|---|---|---|
| Happiness | Do users like it? | CSAT after first send; short in-product survey score |
| Engagement | How much do they use it? | Invoices sent per active user per week |
| Adoption | Do new users or new features get used? | Share of active users who used "send" in their first 7 days |
| Retention | Do they come back? | Week-4 retention of users who sent an invoice |
| Task success | Can they do it well? | Send completion rate, time to first send, error rate |

Worked:

| Category | Goal | Signal | Metric | Target |
|---|---|---|---|---|
| Task success | Send without help | Finish send flow on first try | completion = sends / send-flow starts | >= 85% by 2027-01-15 |
| Adoption | New users discover reminders | Turn reminders on | % of new users with reminders on at day 7 | >= 60% |

Rules: one goal per category; a signal is observable behavior; a metric has a formula with numerator and denominator spelled out.

## AARRR (Dave McClure, 2007)

The product-wide funnel. Marketing owns acquisition; PM and marketing share the rest (`growth-experiments`).

| Stage | Question | Example |
|---|---|---|
| Acquisition | Do people arrive? | Visitors by channel, signup rate |
| Activation | Do they reach the first moment of value? | % of signups who send a first invoice within 24 h |
| Retention | Do they come back? | Weekly cohort retention curves |
| Referral | Do they bring others? | Invites sent per active user; share of signups from referral |
| Revenue | Do they pay? | Conversion to paid, ARPU, expansion revenue |

Fix the funnel from the leakiest high-volume stage, usually activation for a new product. Acquisition spend into a leaky activation step buys churn.

## Defining activation

1. List candidate "aha" actions (sent first invoice, connected Stripe, got first payment).
2. For each, compare retention of users who did it in the first N days vs those who did not (week-4 or week-8 retention).
3. Pick the action with the clearest retention gap that most new users *can* reach, with a time window ("within 24 hours", "within 7 days").
4. This is correlation, not proof - confirm with an experiment that pushes users toward the action and watches retention.
5. Write it as a precise rule: `activated = sent >= 1 invoice within 24h of signup`.

## Metric trees

Write the North Star as a formula of inputs so each team sees its lever:

```
Invoices paid / week
  = active freelancers
  x invoices sent per active freelancer / week
  x share paid (within 30 days)

active freelancers = new activated + retained from last period - churned
```

Each PRD names one node. A PRD that cannot name a node is either infrastructure (say so) or not worth doing now.

## Retention, read correctly

- Use cohort curves (by signup week), not a single blended number; mix shifts hide decay.
- A curve that flattens means a retained core exists; one that keeps falling to zero means no product-market fit for that cohort yet.
- Define "active" with the core action (sent an invoice), not with "logged in".

## Learning and prototype projects

For personal learning tools or research prototypes, the "North Star" is often a learning or capability outcome: problems solved correctly per week, time to reproduce a paper's result, an evaluation score on a fixed benchmark split. Keep the same discipline: baseline, target, date, guardrail (e.g. "no data leakage between train and test"), decision rule. See `ml-research` and `tutoring`.
