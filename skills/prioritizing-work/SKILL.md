---
name: prioritizing-work
description: Use when there are more candidate features, stories, bugs or ideas than capacity and an order or cut is needed - "what should we build first", "prioritize the backlog", "roadmap", "MVP scope", "what can we cut", "too much for this release", MoSCoW-ing PRD stories, or choosing between competing work orders. Gives method selection (RICE, MoSCoW, Kano, cost of delay / CD3, Now-Next-Later), the vertical MVP cut, an ordered list with a cut line, and what each yes pushed out.
---

# Prioritizing Work

## Overview

Prioritization turns a pile into an order and a cut line. Frameworks exist to make trade-offs explicit and arguable, not to produce false precision.

**Core principle:** every "yes" names what it pushes out. A list that only grows is a wishlist.

## When to use

- "What should we build / prioritize / roadmap / cut" requests.
- Writing a PRD: MoSCoW the stories and cut the MVP (`writing-prds`).
- Backlog grooming after a launch or retro (`shipping-releases` Learn phase, `product-metrics` reviews).
- Choosing between ready work orders when capacity is short (`orchestrating-agents`).
- A learner's study plan or a research agenda with more topics than weeks: same method, value = what it unlocks next.

**Do not use** for a single request (that is `product-intake`) or for ordering tasks inside a plan - dependencies decide that (`writing-plans`).

## The Iron Law

```
EVERY "YES" NAMES WHAT IT PUSHES OUT.
The output is an ordered list and a cut line, with sources for every number.
Changing scope order is the user's decision.
```

## Pick the method

| Situation | Method | Why |
|---|---|---|
| Many comparable candidates, some data | **RICE** | Comparable score, forces explicit confidence |
| Scoping one release / PRD | **MoSCoW** | Fast cut line with the user |
| Which features delight vs are expected | **Kano** | Separates hygiene from differentiation |
| Deadlines, seasonality, compliance, a closing window | **Cost of delay / CD3** | Urgency is a cost, not a mood |
| Sharing a roadmap without fake dates | **Now / Next / Later** | Commits to order, not calendar |

One primary method per decision. Combine only when the second answers a different question (Kano to classify, then RICE within a class). Formulas, scales and worked tables: `references/frameworks.md`.

### RICE in one block

```
RICE = (Reach x Impact x Confidence) / Effort          (Intercom's formulation)
Reach: people or events per period, from data   Impact: 3 / 2 / 1 / 0.5 / 0.25
Confidence: 100% / 80% / 50%  (below 50%: do discovery, not a build)
Effort: person-weeks across ALL disciplines (build, review, QA, docs, launch)

| Item          | Reach/qtr | Impact | Conf | Effort | RICE | Source            |
|---------------|-----------|--------|------|--------|------|-------------------|
| CSV import    | 1200      | 1      | 80%  | 1      | 960  | 43 tickets/qtr x  |
| Team spaces   | 300       | 2      | 50%  | 4      | 75   | assumption #2     |
```

### MoSCoW in one block

- **Must** - without it the release fails its goal or is unsafe or illegal. If it could ship without it, it is not a Must.
- **Should** - important and painful to leave out, but a workaround exists.
- **Could** - nice to have; first to drop.
- **Won't (this time)** - explicitly out; recorded as non-goals in the PRD.

Healthy shape: Musts well under capacity (a common DSDM guide is no more than about 60% of effort) so Should/Could absorb surprises. If everything is a Must, ask "what happens if we ship without it?" per item.

## The process

Create a todo per step.

1. **Gather candidates** - PRD stories, brief, backlog, support data, retro actions, metric reviews.
2. **Normalize** - each candidate becomes a problem or outcome statement with an owning discipline. Merge duplicates; split anything that is really three things.
3. **Pick the method** from the table; say which and why in one line.
4. **Score or sort with sources.** Every number names where it came from (query, ticket count, interview count, stated bet). Unknown is allowed; invented is not.
5. **Sanity-check the top five** against strategy and the North Star (`product-metrics`). Overrule a score only with a written reason.
6. **Draw the cut line** for the capacity you actually have - including review, QA, docs and launch effort.
7. **Name what each yes pushes out.** For every item above the line, the item just below it is the price.
8. **Present** - ordered list, method, cut line, what was pushed out, the calls you made. Get the user's yes on the order: it is a scope decision.
9. **Record** - MoSCoW in the PRD; Now/Next/Later in `docs/superskill/brief.md` roadmap section; ledger line if it changes an approved plan.

## The MVP cut

The MVP is the smallest release that tests the riskiest assumption with real users **and** that they would actually use - not the first third of the full vision.

1. Take the core job from `product-discovery`.
2. Walk the user's journey for that job end to end; mark each step's minimum viable form: manual, concierge, hard-coded, or built.
3. Keep every step needed to complete the job once; cut what only makes it nicer, faster, or more general.
4. Keep what the guardrails need: security basics, data integrity, accessibility basics, and the analytics events that tell you if it worked.
5. Cut by **vertical slice** (one journey works fully), never horizontal (all screens half-built).
6. Write what was cut into the PRD's Later / Won't list so it is visible, not forgotten.

Test the cut: "If only this ships, can a real user finish the job, and will we learn whether the riskiest assumption is true?"

```
Journey: overdue invoice -> client reminded -> client pays -> reminders stop
  detect overdue      built (daily job)                     KEEP
  send reminder       built (existing mailer)               KEEP
  custom schedule     hard-coded +3/+7/+14                  CUT to Later
  tone presets        one fixed template                    CUT to Later
  payment detection   Stripe webhook (riskiest: assump. #1) KEEP
  offline payments    manual "mark as paid" button          KEEP (guardrail: no nagging)
  reminder analytics  reminder_sent, invoice_paid events    KEEP (measures success)
```

## Presenting the result

```
Method: MoSCoW for release 1 (scoping one PRD). Capacity: ~3 agent-days incl. review and QA.
Must:   US-1 overdue detection, US-2 reminder send, US-3 stop on payment, US-4 mark as paid
Should: US-5 reminder history on the invoice                 <- cut line
Could:  US-6 tone presets, US-7 custom schedule
Won't:  SMS, subscription dunning
Pushed out by saying yes to US-3 (webhook): US-5 history moves to release 2.
Calls I made: offline "mark as paid" is a Must because without it paid clients get nagged (anti-goal).
Approve this order?
```

## Worked example - good vs bad

User: "We have 12 ideas in the backlog and two weeks. What first?"

<Bad>
"Here's my prioritized list: 1. Team spaces (high impact) 2. Dark mode (users love it) 3. CSV import 4. API ... 12. Slack bot. Let me know if you want changes!"
No method, no sources, no capacity, no cut line, nothing pushed out, "users love it" is not evidence, and the order silently changes scope without asking.
</Bad>

<Good>
"Method: RICE (12 comparable items, ticket and usage data exist). Capacity: about 6 person-weeks including review, QA and docs.

| # | Item | RICE | Source of reach | Effort |
|---|---|---|---|---|
| 1 | CSV import | 960 | 43 tickets/qtr x accounts | 1 |
| 2 | Payment links | 267 | assumption #1 untested (50%) | 3 |
| 3 | Dark mode | 400 | settings survey n=212 | 1 |
--- cut line (5 pw used) ---
| 4 | Team spaces | 75 | 3 interviews | 4 |

Override: Payment links above Dark mode despite a lower score - it tests the riskiest assumption; if it fails, three Later items die with it.
Pushed out: Team spaces (needs discovery first - confidence 50%), API v2, Slack bot.
Approve this order?"
</Good>

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Everything is a Must" | Then nothing is. Ask what happens if it ships without each one. |
| "RICE says 960 vs 940, so A wins" | Scores are arguments, not measurements. Close scores are judgment calls; say why. |
| "We'll put dates on the whole roadmap" | Dates past Now are guesses that become promises. |
| "The loudest customer asked for it" | One voice is anecdote. Check reach. |
| "Let's build a bit of every feature" | Horizontal slices ship nothing usable. Cut vertically. |
| "Confidence 100%, it's obvious" | Obvious without evidence is 50%. |
| "Effort is small, AI writes it fast" | Review, QA, docs, support and launch are effort too. |
| "We can't cut anything, it's all needed" | Then the date or the team moves. Say which, out loud. |

## Red flags - STOP

- A score with no source column.
- No cut line, or a cut line above total capacity.
- An MVP that is a horizontal layer ("all the screens, no backend").
- An MVP that does not test the riskiest assumption.
- You reordered approved scope without asking the user.

## Quick reference

| Question | Answer with |
|---|---|
| Which first, many items? | RICE, sources per number |
| What is in this release? | MoSCoW + MVP cut |
| Which features differentiate? | Kano |
| Which is urgent? | Cost of delay, CD3 = CoD / duration |
| How do we show the roadmap? | Now / Next / Later, outcomes not features |

## Integration

- **Before:** `product-discovery` (core job, riskiest assumptions), `product-metrics` (what each item should move).
- **After:** `writing-prds` (MoSCoW and MVP cut live there), `writing-plans` (the Now slice becomes work orders).
- **Inputs from:** `shipping-releases` (retro actions), `growth-experiments` (experiment backlog).
- **References:** `references/frameworks.md`.
