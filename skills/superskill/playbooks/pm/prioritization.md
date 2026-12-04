# PM: Prioritization

Decide what to build first, what to cut, and what to park - with a method the user can see and argue with, not a gut ranking.

## When to use

- Several candidate features or bets compete (roadmap, backlog grooming, "what should we build next").
- Scoping a release inside a PRD (which stories are in the MVP).
- Ordering work orders when capacity is limited.

## Principles

- **Outcome over output.** Rank by expected impact on the goal metric, not by how easy or fun.
- **Make the trade-off visible.** Every ranking shows its inputs; the user can change an input and see the result change.
- **Cut scope, not quality.** A smaller feature that meets the bar beats a bigger one that ships broken.
- **Cost of delay is real.** Something that unblocks other work, or whose window closes, can outrank something with higher raw impact.
- **Agent-built cost is different.** Build effort compresses with AI help; review, testing, design decisions, and user validation compress much less. Estimate those honestly.

## Pick the method

| Situation | Method |
|---|---|
| Release scope for one PRD | **MoSCoW** |
| Comparing 5-50 candidate features | **RICE** |
| Deciding which features delight vs. are table stakes | **Kano** |
| Quick sort with the user in chat | **Impact / Effort 2x2** |
| Sequencing dependent work | **Dependency order + cost of delay** (with `board.mjs`) |

### MoSCoW (release scope)

- **Must:** the release fails its goal without it. Keep Musts to roughly 60% of the effort budget so there is room for surprises.
- **Should:** important, painful to leave out, but there is a workaround.
- **Could:** nice to have; first to go when time runs out.
- **Won't (this time):** explicitly out; goes to the PRD's "Out of scope / later" list.

Test for every Must: "If we ship without this, does the primary metric still move?" If yes, it is not a Must.

### RICE (comparing features)

`RICE score = (Reach x Impact x Confidence) / Effort`

| Factor | Definition | Scale |
|---|---|---|
| Reach | Users or events affected per time period (e.g. per quarter) | absolute number from data or estimate |
| Impact | Effect per user on the goal metric | 3 massive, 2 high, 1 medium, 0.5 low, 0.25 minimal |
| Confidence | How sure we are about reach and impact | 100% high, 80% medium, 50% low |
| Effort | Total person-time across all disciplines (build + review + QA + design + marketing) | person-weeks or days |

Always show the table, not only the ranking:

```
| Feature        | Reach/qtr | Impact | Conf | Effort | RICE | Notes            |
|----------------|-----------|--------|------|--------|------|------------------|
| Bulk invite    | 1200      | 1      | 80%  | 2      | 480  | sales asks often |
| SSO (SAML)     | 150       | 3      | 80%  | 6      | 60   | unblocks 2 deals |
```

Then apply judgment on top and say where you overrode the score (e.g. SSO unblocks revenue: cost of delay). Low confidence (50%) items are candidates for a cheap test first (`discovery.md`).

### Kano (what kind of value)

Classify each feature from the user's point of view:

- **Must-be (basic):** absence causes dissatisfaction; presence is not noticed (password reset, export).
- **Performance (linear):** more is better (speed, storage, integrations count).
- **Attractive (delighters):** unexpected; absence is fine, presence delights.
- **Indifferent / Reverse:** nobody cares, or some users dislike it.

Use it to make sure the MVP has all must-be basics for its wedge, enough performance to beat the status quo, and at most one or two delighters.

### Impact / Effort 2x2

Quick wins (high impact, low effort) first; big bets (high/high) need a PRD; fill-ins (low/low) only when idle; money pits (low impact, high effort) are cut.

## Process

1. List candidates with a one-line outcome each (link to PRD stories where they exist).
2. Pick the method from the table above; say which and why.
3. Fill inputs from data where it exists (analytics, support tickets, sales notes); mark estimates as estimates.
4. Score, sort, then apply cost of delay and dependencies. Write every override with a reason.
5. Present the result: the table, the top recommendation, what gets cut or parked, and what evidence would reorder it.
6. Record the decision in the PRD (MoSCoW) or a roadmap section in `docs/superskill/brief.md`.

## Roadmap format (Now / Next / Later)

Prefer outcome-based Now / Next / Later over date-based Gantt charts:

```
Now   (committed, in PRD)      - outcome, PRD link, owner
Next  (shaped, not committed)   - outcome, open questions
Later (ideas, needs discovery)  - problem to explore
```

Only "Now" gets dates. Move items between columns when evidence changes, and log why.

## Checklist

- [ ] Candidates stated as outcomes
- [ ] Method chosen and named
- [ ] Inputs visible; estimates marked; data cited
- [ ] Overrides of the score written with reasons
- [ ] Cuts and parked items recorded (Won't / Later)
- [ ] User saw the table and agreed

## Red flags

| Thought | Reality |
|---|---|
| "Everything is a Must" | Then nothing is. Apply the "metric still moves?" test. |
| "Effort is tiny, the agent builds it in minutes" | Count review, QA, design and validation effort too. |
| "The loudest customer asked for it" | One voice is Reach = 1. Score it like everything else. |
| "I'll just give the ranking" | Show the inputs so the user can disagree with a number, not with you. |
| "Let's add it to this release, it's small" | Scope creep. Re-run MoSCoW; something else moves to Won't. |

## Outputs

- A scored table, a recommendation, and recorded cuts.
- MoSCoW scope in the PRD; Now/Next/Later in the brief or roadmap section.

## Links

- [discovery.md](discovery.md), [prd.md](prd.md), [planning.md](planning.md), [metrics.md](metrics.md)
