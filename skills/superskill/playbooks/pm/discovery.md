# PM: Discovery

Understand the problem space well enough to define the right product: who has the problem, how painful it is, what they use today, and which assumptions could kill the idea. Discovery feeds the PRD and positioning.

Premise and demand checks adapted from gstack `/office-hours` (MIT); see `NOTICE.md`.

## When to use

- Size L (new product, MVP, major feature bet), or M when the user/problem is unclear.
- "Plan / roadmap / what should we build" requests (PM-only mode).
- Skip for S/XS and for features whose user and problem are already proven in the existing product.

## Principles

- **Specificity is the only currency.** "SMBs in healthcare" is not a user. A role, a context, a moment of pain is.
- **Interest is not demand.** Rank evidence: payment > signed commitment > repeated unprompted usage > priced intent > unpriced intent > praise.
- **The user's words beat the pitch.** Record the language users use for the problem; it becomes headline copy later.
- **The status quo is the real competitor** - the spreadsheet, the manual process, "doing nothing".
- **Narrow beats wide, early.** Find the wedge, then expand from strength.
- **Time-box it.** Discovery for an agent-built MVP is hours, not weeks. Stop when the riskiest assumptions are named and the next decision is clear.

## Process

### 1. Frame the problem

Write one paragraph: *[User] struggles to [job] when [situation], because [obstacle]. Today they [workaround], which costs them [time/money/risk].* If you cannot fill every bracket, that is your first set of questions.

### 2. Users and jobs (JTBD)

For each primary user segment (keep it to 1-2 for an MVP):

- **Job statement:** "When [situation], I want to [motivation], so I can [expected outcome]."
- **Functional, emotional, social** dimensions of the job.
- **Forces of progress:** push of the current situation, pull of the new solution, anxiety about switching, habit of the present.
- **Moment of struggle:** the trigger that makes them look for a solution.

Hand ICP and JTBD to Marketing; they own the positioning built on top (`../marketing/positioning.md`).

### 3. Alternatives and landscape

List what users do instead, in three groups:

| Group | Examples | Why they fall short for our user |
|---|---|---|
| Direct competitors | products solving the same job | |
| Indirect / adjacent | general tools bent to the job | |
| Status quo | spreadsheet, email, manual, do nothing | |

Search before building: check whether an existing library, service, or product already solves most of it (web search when available). Cite what you found. Note what is table stakes vs. where there is room to be different.

### 4. Assumptions map

Write every assumption the idea depends on, then classify:

| Assumption | Type | Evidence today | Risk if wrong | Test |
|---|---|---|---|---|
| Users will connect their bank | Value / Usability / Feasibility / Viability | none / weak / strong | high / med / low | cheapest test |

- **Value:** will they want it? **Usability:** can they use it? **Feasibility:** can we build it? **Viability:** does it work for the business (pricing, legal, cost)?
- Riskiest = high risk + weak evidence. Those drive the MVP scope or a spike before the PRD.

### 5. Cheapest tests

For each risky assumption, pick the cheapest way to learn: a conversation script, a fake-door or landing page with an email capture (Marketing builds it, `../marketing/copywriting.md`), a concierge/manual version, a technical spike, a pricing page test. Write what result would change the plan *before* running it.

### 6. Opportunity and wedge

- **Opportunity:** the user outcome we will move, and why it matters now.
- **Wedge:** the smallest valuable slice (one user, one job, one workflow).
- **Expansion path:** two or three next steps if the wedge works - written down, explicitly out of MVP scope.

### 7. Recommend

Close with a position, not a survey: "Build X for Y first, because Z. Evidence that would change this: ..." Ask the user to confirm before the PRD.

## Discovery notes format

Write to `docs/superskill/brief.md` (append a Discovery section) or `docs/superskill/discovery/<slug>.md` for larger efforts:

```
## Discovery - <slug>
Problem statement:
Primary user + JTBD:
Moment of struggle:
Alternatives (direct / indirect / status quo):
Assumptions (riskiest first):
Tests run / planned and results:
Wedge + expansion path:
Recommendation (+ what would change it):
Sources:
```

## Checklist

- [ ] Problem statement with every bracket filled
- [ ] 1-2 user segments with job statements and moment of struggle
- [ ] Alternatives incl. status quo; search-before-building done and cited
- [ ] Assumptions mapped; top 3 risks have a test or an explicit accept
- [ ] Wedge and expansion path written; expansion marked out of scope
- [ ] Recommendation with a stated position; user confirmed
- [ ] ICP/JTBD handed to Marketing

## Red flags

| Thought | Reality |
|---|---|
| "Our users are everyone who ..." | Then you cannot find anyone. Name one person and their moment. |
| "People said they love it" | Love is free. What did they do or pay? |
| "No competitors - blue ocean!" | The status quo is a competitor. If it is "nothing", the pain may be too small. |
| "We need the whole platform first" | If no slice is valuable alone, the value proposition is not clear yet. |
| "Let's research for another round" | Time-box. Name the riskiest assumption and test it. |
| "I know this market, no need to search" | Search before building; facts move. Cite sources. |

## Outputs

- Discovery notes (problem, users/JTBD, alternatives, assumptions, wedge, recommendation).
- Inputs for `prd.md` (problem, users, goals) and `../marketing/positioning.md` (ICP, alternatives, language).

## Links

- Previous: [intake.md](intake.md), Next: [prd.md](prd.md), [prioritization.md](prioritization.md)
- Marketing: [../marketing/positioning.md](../marketing/positioning.md), [../marketing/growth.md](../marketing/growth.md)
- Metrics framing: [metrics.md](metrics.md)
