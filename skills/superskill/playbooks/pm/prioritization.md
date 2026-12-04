# Prioritization - decide what goes first, and what does not go at all

The PM's tool for turning a pile of ideas, stories or bugs into an ordered list and an MVP cut. Frameworks are for making trade-offs explicit and arguable, not for producing false precision.

## Purpose / When to use

- "What should we build / prioritize / roadmap" requests.
- Writing a PRD: MoSCoW the stories and cut the MVP (`playbooks/pm/prd.md`).
- Backlog grooming after a launch or retro (`playbooks/pm/delivery.md`, Learn phase).
- Choosing between competing work orders when capacity is short.

## Iron Law

```
EVERY "YES" NAMES WHAT IT PUSHES OUT.
Prioritization that only adds is a wishlist. The output is an order and a cut line.
```

## Pick the method

| Situation | Method | Why |
|---|---|---|
| Many comparable candidates, some data | **RICE** | Comparable score, forces explicit confidence |
| Scoping one release / PRD | **MoSCoW** | Fast cut line with the user |
| Deciding which features delight vs are expected | **Kano** | Separates hygiene from differentiation |
| Time-sensitive work (deadline, seasonality, competitor, compliance) | **Cost of delay / CD3** | Urgency is a cost, not a mood |
| Communicating a roadmap without fake dates | **Now / Next / Later** | Commits to order, not calendar |

Use one primary method per decision. Combine only when it answers a different question (e.g. Kano to classify, then RICE to order within a class).

## RICE

Score = (Reach x Impact x Confidence) / Effort. Defined by Intercom:

| Factor | Meaning | Scale |
|---|---|---|
| Reach | People/events affected per time period (e.g. users per quarter) | Real number from data or a stated estimate |
| Impact | Effect on the goal per person | 3 massive, 2 high, 1 medium, 0.5 low, 0.25 minimal |
| Confidence | How much evidence backs reach and impact | 100% high, 80% medium, 50% low (below that: discovery work, not a bet) |
| Effort | Total work across all disciplines | Person-weeks or person-months (be consistent) |

```
| Item              | Reach/qtr | Impact | Conf | Effort | RICE  | Notes            |
|-------------------|-----------|--------|------|--------|-------|------------------|
| CSV import        | 1200      | 1      | 80%  | 1      | 960   | top support ask  |
| Team workspaces   | 300       | 2      | 50%  | 4      | 75    | assumption #2    |
```

Rules: write the source of each number; anything at 50% confidence earns a discovery task before a build task; re-score when evidence changes. Effort for AI-assisted builds is still real effort - include review, QA, docs and launch, not only coding.

## MoSCoW

Sort stories for a specific release (originated in the DSDM method):

- **Must** - without it the release fails its goal or is unsafe/illegal. If you could ship without it, it is not a Must.
- **Should** - important, painful to leave out, but there is a workaround.
- **Could** - nice to have; first to drop when time runs short.
- **Won't (this time)** - explicitly out; recorded as non-goals in the PRD.

Healthy shape: Musts are well under the full capacity (a common guide is no more than about 60% of effort), so Should/Could absorb surprises. If everything is a Must, nothing is - push back with "what happens if we ship without it?"

## Kano

Classify by how presence/absence affects satisfaction:

| Category | Absent | Present | Implication |
|---|---|---|---|
| Must-be (basic) | Angry | Neutral | Do it, do it adequately, do not over-invest |
| One-dimensional (performance) | Unhappy | Happier in proportion | Compete on it; measure it |
| Attractive (delighter) | Neutral | Delighted | Differentiates; one or two well-chosen ones per release |
| Indifferent | Neutral | Neutral | Cut |
| Reverse | Happier | Unhappy | Cut or make optional |

Use the paired question (how would you feel if it had X / did not have X) in interviews when you can; otherwise classify from support tickets and reviews and say it is an estimate. Delighters decay into basics over time - re-check yearly.

## Cost of delay and CD3

Cost of delay = value lost per unit of time the item is not live. Sources: revenue not earned, cost not saved, risk not reduced (compliance deadline, security exposure), option value lost (a window that closes).

CD3 = cost of delay / duration. Do the highest CD3 first; it minimizes total delay cost across the queue.

```
| Item               | CoD / week | Duration (wk) | CD3  |
|--------------------|------------|---------------|------|
| Fix billing leak   | 4000       | 1             | 4000 |
| SSO for enterprise | 6000       | 4             | 1500 |
```

Name the urgency profile: standard (linear), fixed date (worthless after), expedite (cost now is huge), intangible (low now, rises later - tech debt, platform risk). Fixed-date items get scheduled backwards from the date with buffer.

## Now / Next / Later

The roadmap format to share outside the team:

- **Now** - committed, in progress or next up, with work orders. Specific.
- **Next** - shaped and likely; problems understood, solution sketched. Order may change.
- **Later** - problems worth solving; no solution committed.

Each item is phrased as a problem or outcome, links to its PRD/brief, and carries the metric it should move. No dates past "Now" unless a real external date exists.

## The MVP cut

The MVP is the smallest release that tests the riskiest assumption with real users and is something they would actually use - not the first third of the full vision.

1. List the core job (from `playbooks/pm/discovery.md`).
2. Walk the user's journey for that job end to end; mark each step's minimum viable form (manual, concierge, hard-coded, or built).
3. Keep every step needed to complete the job once; cut everything that only makes it nicer, faster, or more general.
4. Keep what the guardrails need: security basics, data integrity, accessibility basics, the analytics events that tell you if it worked.
5. Cut by vertical slice (one journey works fully), never horizontal (all screens half-built).
6. Write what was cut into the PRD's Later / Won't list so it is visible, not forgotten.

Test the cut: "If only this ships, can a real user finish the job, and will we learn whether our riskiest assumption is true?"

## Process

1. Gather candidates (PRD stories, brief, backlog, support data, retro actions).
2. Make each a problem/outcome statement with an owner discipline.
3. Pick the method from the table; score or sort with sources written down.
4. Sanity-check the top 5 against strategy and the North Star (`playbooks/pm/metrics.md`). Overrule a score only with a written reason.
5. Draw the cut line for the capacity you actually have.
6. Present: ordered list, cut line, what each "yes" pushed out, and the calls you made. Get the user's yes on the order (it is a scope decision).
7. Record in the PRD (MoSCoW) or `docs/superskill/brief.md` roadmap section (Now/Next/Later).

## Red flags

| Thought | Reality |
|---|---|
| "Everything is a Must" | Then nothing is. Ask what happens if it ships without each one. |
| "RICE says 960 vs 940, so A wins" | Scores are arguments, not measurements. Close scores = judgment call; say why. |
| "We'll put dates on the whole roadmap" | Dates past Now are guesses that become promises. |
| "The loudest customer asked for it" | One voice is anecdote. Check reach. |
| "Let's build a bit of every feature" | Horizontal slices ship nothing usable. Cut vertically. |
| "Confidence 100%, it's obvious" | Obvious without evidence is 50%. |
| "Effort is small, AI writes it fast" | Review, QA, docs, support and launch are effort too. |

## Outputs

- Ordered list with method, scores/sorting and sources
- Cut line and what was pushed out
- MoSCoW in the PRD and/or Now/Next/Later in the brief
- User approval of the order when it changes scope

## Related

- `playbooks/pm/discovery.md` - riskiest assumptions and core job
- `playbooks/pm/prd.md` - where MoSCoW and the MVP cut live
- `playbooks/pm/metrics.md` - what each item should move
- `playbooks/pm/planning.md` - turning the "Now" slice into work orders
