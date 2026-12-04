# Assumption tests - catalogue, interviews, sample sizes

Part of `product-discovery` (step 6). Pick the cheapest test that could prove the riskiest assumption wrong. Cheap means hours or days, not a sprint.

## Test catalogue

| Test | Tests | Cost | What a result looks like | Watch out for |
|---|---|---|---|---|
| Problem interviews (5-10) | Desirability: is the pain real, what do they do today | 1-3 days | Repeated stories of the same workaround and its cost | Leading questions; hearing compliments as evidence |
| Fake door / painted door | Desirability of one feature | Hours | Click-through on a button or link that explains "coming soon" | Ethics: tell users promptly, never take money for nothing |
| Landing page + signup or pre-order | Demand for a product | 1-2 days | Conversion of targeted traffic; pre-orders beat emails | Untargeted traffic makes any number meaningless |
| Concierge MVP | Desirability + viability; you do the work by hand | Days-weeks | Users keep coming back; you learn the real steps | Does not test whether software can do it |
| Wizard of Oz | Usability + desirability; looks automated, a human runs it | Days | Task completion, repeat use | Hidden human cost; do not scale it |
| Clickable prototype | Usability | 1-3 days | 5 users complete the core task unaided | Tests the flow, not demand |
| Technical spike | Feasibility | Hours-2 days | Works / does not work against the real API or data | Spikes are throwaway; keeping one is a new request |
| Pricing test (priced LOI, payment link) | Viability | Days | Someone pays or signs at a stated price | Unpriced letters of intent prove little |
| Data pull / log analysis | Any, when the behavior already exists | Hours | A number from your own system | Tracking bugs; check the query on a known case |

Rule: a test has a **falsifiable line written before it runs**, a date, and the decision each outcome triggers.

```
Assumption: Freelancers will connect Stripe.
Test: fake-door "Get paid by card" button on the invoice screen, 2026-12-04 to 2026-12-18.
Kill line: < 10% of users who view an invoice click it.
If killed: ship manual "mark as paid" only; revisit after 100 more active users.
If passed: build payment links (option B) as the MVP.
```

## Interview guide (problem interviews)

Ask about their past behavior, not your idea. Compliments and hypotheticals are noise.

Good questions:
- "Tell me about the last time <situation> happened. What did you do?"
- "What was the hardest part? Why?"
- "What have you tried to fix it? What did that cost?"
- "What happens if it does not get fixed?"
- "Who else is involved when this happens?"
- "Can you show me?" (screen-share the spreadsheet, the inbox, the workaround)

Bad questions:
- "Would you use a tool that...?" (everyone says yes)
- "How much would you pay for...?" (stated price is not paid price)
- "Do you think this is a good idea?" (asks for a compliment)

After each interview, write three lines: the workaround, its cost, and one surprise. If nothing surprised you after five, you are confirming, not learning.

Five interviews with the right people usually surface the main patterns; stop when new interviews stop adding new workarounds. That is a qualitative stopping rule, not a statistical one.

## Sample-size sanity for quantitative tests

- Conversion tests need enough traffic to tell signal from noise. As a rough guide, with a baseline around 10% and n visitors per arm, the 95% interval half-width is about 1.96 x sqrt(0.1 x 0.9 / n): at n = 100 that is about +/- 6 points, at n = 400 about +/- 3 points. If you cannot reach a sample that separates your kill line from your hoped-for result, use a qualitative test instead.
- Decide sample size and duration before starting. Peeking and stopping when it looks good inflates false positives.
- For real A/B tests and power calculations, use `growth-experiments`.

## Ethics and safety

- Fake doors: explain on click, never collect payment for something that does not exist, and keep the window short.
- Concierge and Wizard of Oz: do not mislead users about data handling; a human seeing their data must be covered by your privacy terms.
- Never store interview notes with personal data in the repo; use roles or initials.

## Feeding results back

Update the assumptions map row: evidence level, result, decision, date. A killed assumption changes the brief's chosen approach or the PRD's MVP cut (`prioritizing-work`). A passed one raises confidence in RICE scores.
