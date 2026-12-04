# Reading results - from numbers to decisions

Part of `product-metrics` (reviews and the Learn phase).

## The review format

Every metric line in a review has four parts:

```
<metric>: <value> (<change vs baseline/last period>) - cause: <most likely cause + evidence> - decision: <what we do>
Late-payment rate: 33% (from 41%, -8 pts in 2 weeks) - cause: reminders (cohort with reminders 29% vs
without 40%, same signup months) - decision: continue; check again 2027-01-15 against the 33% rule.
```

A number without a cause is trivia; a cause without evidence is a story; a review without a decision is a meeting.

## Before you believe a movement

Walk this list; any "yes" must be ruled out or quantified:

1. **Tracking change?** A deploy that touched the emitter, an SDK upgrade, a renamed event.
2. **Mix shift?** A different share of segments (new market, a big customer, a campaign bringing different users).
3. **Seasonality or calendar?** Holidays, month-end (invoicing!), weekday mix.
4. **Something else shipped?** Pricing, onboarding, emails, outages, competitor events.
5. **Bots or test traffic?**
6. **Small numbers?** 3 -> 6 is "+100%". Report counts next to rates.
7. **Survivorship?** Only users who stayed are in the denominator.

## Comparing properly

- **Cohorts over before/after.** Users who got the feature vs comparable users who did not, in the same period.
- **Holdouts** for features rolled out by flag: keep a small random share without the feature for a few weeks.
- **A/B tests** when traffic allows: pre-register the metric, minimum detectable effect, sample size and duration; do not stop early when it looks good (peeking inflates false positives); check guardrails as well as the target. Power calculations: `growth-experiments`.
- **Qualitative evidence** when traffic does not allow: 5-10 user conversations, support ticket themes, session recordings - labelled as qualitative, not dressed up as significance.

## Rough uncertainty for a proportion

For a rate p measured on n users, the 95% interval half-width is roughly 1.96 x sqrt(p(1-p)/n). Late-payment rate 33% on 150 paid invoices: 1.96 x sqrt(0.33 x 0.67 / 150) ~= 0.075, so 33% +/- 7.5 points - the drop from 41% is suggestive, not conclusive. Say so. For anything beyond this rough check use `data-analysis`.

## Decisions after a launch (2-4 weeks)

| Result | Decision |
|---|---|
| Target hit, guardrails fine | Expand: next items from Later; consider removing the flag |
| Moving toward target, guardrails fine | Iterate: the smallest change that should help most; re-check at the decision-rule date |
| Flat, guardrails fine | Hold or kill: was the riskiest assumption wrong? Go back to `product-discovery` |
| Guardrail breached | Roll back or fix first, whatever the target says |

Write the decision and the reason into the PRD's results section (or the retro), and feed new items to `prioritizing-work`.

## Presenting

- Charts: one message per chart, labelled axes, the target line drawn, the launch date marked (`explaining-visually`).
- In Jarvis tasks, put the table or chart on the user's screen with `show_artifact` (kind `table` or `chart` with an inline Vega-Lite spec) and say one spoken sentence about it.
