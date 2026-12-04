# Prioritization frameworks - definitions, scales, worked tables

Part of `prioritizing-work`. Use one primary method per decision.

## RICE (Intercom)

Score = (Reach x Impact x Confidence) / Effort.

| Factor | Meaning | Scale |
|---|---|---|
| Reach | People or events affected per time period (e.g. users per quarter) | A real number from data, or a stated estimate with its basis |
| Impact | Effect on the goal per person reached | 3 massive, 2 high, 1 medium, 0.5 low, 0.25 minimal |
| Confidence | How much evidence backs reach and impact | 100% high, 80% medium, 50% low |
| Effort | Total work across all disciplines | Person-weeks or person-months; be consistent |

Rules:
- Write the source of every number in a column. "43 support tickets last quarter x 28 average users per account" is a source; "feels like a lot" is not.
- Anything at 50% confidence earns a discovery task (`product-discovery`) before a build task. Below 50% it is not a bet yet.
- Re-score when evidence changes; keep the old score in the history so the change is visible.
- Effort for AI-assisted builds still includes review, QA, docs, support and launch.
- Treat scores within about 20% of each other as ties and decide on judgment, in writing.

Worked table:

| Item | Reach/qtr | Impact | Conf | Effort (pw) | RICE | Sources |
|---|---|---|---|---|---|---|
| CSV import | 1200 | 1 | 80% | 1 | 960 | tickets x accounts, 2026-Q4 |
| Payment links | 800 | 2 | 50% | 3 | 267 | assumption #1 untested |
| Team spaces | 300 | 2 | 50% | 4 | 75 | 3 interviews |
| Dark mode | 2000 | 0.25 | 80% | 1 | 400 | settings survey n=212 |

Reading it: Dark mode outscores Payment links on RICE, but Payment links tests the riskiest assumption - that is a strategy override, written down: "Payment links first: it decides whether the product's core bet holds."

## MoSCoW (DSDM)

Originated in the DSDM agile method. Sort for a specific release with the user:

| Class | Definition | Test |
|---|---|---|
| Must | Release fails its goal, or is unsafe or illegal, without it | "If we ship without it, do we still ship?" - if yes, not a Must |
| Should | Important, painful to omit, workaround exists | Name the workaround |
| Could | Nice to have; first to drop | Would anyone notice in week one? |
| Won't (this time) | Out of this release, recorded | Goes into PRD non-goals |

DSDM guidance keeps Musts to no more than about 60% of effort, so Shoulds and Coulds form the contingency.

## Kano

Classify by how presence or absence affects satisfaction:

| Category | Absent | Present | Implication |
|---|---|---|---|
| Must-be (basic) | Angry | Neutral | Do it adequately, do not over-invest |
| One-dimensional (performance) | Unhappy | Happier in proportion | Compete on it; measure it |
| Attractive (delighter) | Neutral | Delighted | One or two per release differentiate |
| Indifferent | Neutral | Neutral | Cut |
| Reverse | Happier | Unhappy | Cut or make optional |

Method: the paired question in interviews - "How would you feel if it had X?" and "How would you feel if it did not have X?" (like it / expect it / neutral / can live with it / dislike it). Without interviews, classify from support tickets and reviews and label it an estimate. Delighters decay into basics over time; re-check yearly.

## Cost of delay and CD3

Cost of delay (CoD) = value lost per unit of time the item is not live. Sources: revenue not earned, cost not saved, risk not reduced (compliance deadline, security exposure), option value lost (a window that closes).

CD3 = cost of delay divided by duration. Doing the highest CD3 first minimizes total delay cost across the queue (the idea is popularized by Don Reinertsen's work on product development flow).

| Item | CoD / week | Duration (wk) | CD3 | Urgency profile |
|---|---|---|---|---|
| Fix billing leak | 4000 | 1 | 4000 | expedite |
| SSO for enterprise deal | 6000 | 4 | 1500 | fixed date (deal closes 2027-01-31) |
| Reporting revamp | 1500 | 3 | 500 | standard |

Urgency profiles:
- **Standard** - cost grows linearly with delay.
- **Fixed date** - worthless after a date; schedule backwards from it with buffer.
- **Expedite** - cost now is huge (security hole, outage, legal); interrupt other work.
- **Intangible** - low cost now, rising later (tech debt, platform risk); reserve a fixed share of capacity rather than scoring it against features.

When CoD numbers are guesses, say so and use relative values (1/3/10) consistently; the ordering logic still holds.

## Now / Next / Later

The roadmap format to share outside the team:

- **Now** - committed, in progress or next up, with work orders. Specific.
- **Next** - shaped and likely; problem understood, solution sketched. Order may change.
- **Later** - problems worth solving; no solution committed.

Each item: a problem or outcome, a link to its brief or PRD, the metric it should move. No dates beyond Now unless a real external date exists.

```markdown
## Roadmap (2026-12-04)
### Now
- Get freelancers paid without chasing - PRD invoice-reminders - late-payment rate
### Next
- Freelancers see cash coming in - brief section "forecast" - weekly active users
### Later
- Teams share clients - assumption #2 untested
```

## Choosing between methods when they disagree

- RICE vs riskiest assumption: test the assumption first; a high-RICE item built on a false premise scores zero.
- RICE vs CD3: if an item has a fixed date, CD3 wins inside its window.
- Kano vs MoSCoW: a Must-be in Kano is usually a Must in MoSCoW; a delighter is rarely a Must.
- Whatever wins, write the reason in one line next to the decision.
