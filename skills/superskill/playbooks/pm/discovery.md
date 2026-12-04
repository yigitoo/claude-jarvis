# Discovery - problem, users, assumptions, alternatives

Phase 1 of the pipeline. The PM (with Marketing) works out whether the problem is real, who has it, what they do today, and which assumptions could sink the plan. The output is `docs/superskill/brief.md`, which the PRD, positioning and metrics all read.

## Purpose / When to use

- **L** work (new product, MVP, big bet) after intake, before the PRD.
- "Plan / roadmap / what should we build / is this worth building" requests (PM-only mode).
- **M** work gets a compressed version: problem statement, user, riskiest assumption, alternatives - 10-20 lines in the brief.
- Skip for XS/S and for bugs.

Discovery is diagnosis, not encouragement. Take a position on every answer and state what evidence would change your mind.

## Iron Law

```
NO PRD WITHOUT A NAMED USER, A STATUS-QUO WORKAROUND, AND A RISKIEST ASSUMPTION.
If you cannot name who has the problem and what they do about it today,
you do not know what you are building yet.
```

## Process

### 1. Problem statement

Write one paragraph, no solution words in it:

```
<Who> struggles to <job/outcome> when <situation>, because <cause>.
Today they <workaround>, which costs them <time/money/risk>.
We know this because <evidence: observed behavior, data, quotes>.
```

Push vague terms until they are measurable. "Seamless onboarding" is a feeling; "38% of signups never create a first project" is a problem.

### 2. Users and ICP

- **Primary user**: role, context, what gets them promoted or fired (B2B), what ruins their day or unlocks their weekend (consumer, hobby).
- **Buyer vs user** (B2B): who pays, who uses, who can block.
- **ICP** (ideal customer profile): firmographics or segment traits that predict fit - size, industry, stack, trigger event. Marketing reuses this in `playbooks/marketing/positioning.md`.
- **Anti-persona**: who this is explicitly *not* for. Saying no sharpens every later decision.

"SMBs" or "developers" is a filter, not a user. Ask for a person: a name, a role, a consequence.

### 3. Jobs to be done

Capture 1-3 jobs in the canonical form:

```
When <situation>, I want to <motivation>, so I can <expected outcome>.
```

For each job note the functional, emotional and social dimensions, and the **forces**: push of the current situation, pull of the new solution, anxiety about switching, habit of the present. A job with weak push and strong habit will not convert no matter how good the product is.

### 4. Evidence of demand

Rank what you have. Behavior beats opinion:

| Strongest | | | | Weakest |
|---|---|---|---|---|
| Paying / prepaid | Signed or priced commitment | Repeated unprompted use | Waitlist / signups | "Sounds interesting" |

Ask: has anyone used it (or a hacked version) without being asked? Did anyone complain when it broke? If the evidence is all at the weak end, say so plainly and make the first milestone a demand test, not a platform.

### 5. Alternatives and competitors

The status quo is the real competitor - the spreadsheet, the Slack thread, the intern, doing nothing.

| Alternative | Type (direct / indirect / status quo) | What users like | What hurts | Price | Why they would switch |
|---|---|---|---|---|---|

Research with the web when available; cite sources; never invent market numbers. If "nothing" is the current solution, the problem may not be painful enough to act on - test that before building.

### 6. Assumptions map (riskiest first)

List every belief the plan depends on, then sort.

| # | Assumption | Type | Importance (H/M/L) | Evidence (H/M/L) | Test | Kill/continue signal |
|---|---|---|---|---|---|---|
| 1 | Freelancers will connect their bank account | Viability | H | L | Fake-door on landing page | <10% click-through in 2 weeks -> rethink |

Types: **desirability** (do they want it), **viability** (will it pay / fit the business), **feasibility** (can we build and run it), **usability** (can they use it). High importance + low evidence = riskiest; it goes first. Every riskiest assumption gets the cheapest test that could prove it wrong: interviews, a fake door, a concierge/manual version, a prototype, a spike. Each test has a falsifiable kill/continue line with a date.

### 7. Challenge the premise

Before converging, ask once and answer honestly:

1. **Right problem?** Could a different framing be dramatically simpler or more valuable?
2. **Do nothing?** What actually happens if we never build this?
3. **Existing leverage?** What in the codebase, platform or market already solves part of it?
4. **Narrowest wedge?** What is the smallest thing someone would use (or pay for) this week? A platform before a proven feature is a red flag.
5. **Future fit?** If the world looks different in three years, does this become more essential or less?

Write the premises as a numbered list and ask the user whether they hold. If you see a better product inside the request, propose it as an option with its trade-off - the user decides.

### 8. Write the brief

Create or update `docs/superskill/brief.md` from `templates/brief.md` (`node <skill-dir>/scripts/new.mjs brief "<product>"`). Sections:

1. Problem statement (step 1)
2. Users, ICP, anti-persona
3. Jobs to be done
4. Evidence of demand (ranked) and gaps
5. Alternatives / competitors table
6. Assumptions map, riskiest first, with tests
7. Premises (as confirmed by the user)
8. Chosen approach (from intake) and why
9. Success signal - one measurable outcome and date (feeds `playbooks/pm/metrics.md`)
10. Open questions

Keep it to 1-2 pages. A brief nobody reads is worse than none.

## Questions that force specificity

Use one at a time, only where the answer is not already known:

- "What is the strongest evidence that someone would be upset if this disappeared tomorrow?"
- "What are they doing right now to solve it, even badly? What does that cost them?"
- "Name the person who needs this most. What happens to them if it stays unsolved?"
- "What is the smallest version someone would use this week?"
- "Have you watched someone use it (or the workaround) without helping? What surprised you?"

If the user wants to skip ahead, ask the two that matter most for their stage, then proceed. Never ask a third time.

## Checklist

- [ ] Problem statement with evidence, no solution words
- [ ] Named primary user, ICP, anti-persona
- [ ] 1-3 JTBD statements with forces
- [ ] Demand evidence ranked; gaps stated
- [ ] Alternatives table including the status quo
- [ ] Assumptions map sorted, riskiest has a test and a kill signal
- [ ] Premises confirmed with the user
- [ ] `docs/superskill/brief.md` written; positioning handed to Marketing

## Red flags

| Thought | Reality |
|---|---|
| "Everyone needs this" | Then you cannot find anyone. Name one person. |
| "We got 500 waitlist signups" | Interest is not demand. What did anyone *do* or pay? |
| "There are no competitors" | The status quo is always a competitor. Or the pain is too small. |
| "We need the full platform before anyone can use it" | Usually means the value is unclear. Find the wedge. |
| "I'll do the research after we start building" | The riskiest assumption decides whether there is anything to build. |
| "The market is growing 20% a year" | Every competitor can cite that. What is *your* thesis? |
| "That's an interesting idea" | Take a position and say what evidence would change it. |

## Outputs

- `docs/superskill/brief.md` (committed)
- Riskiest-assumption tests, scheduled or run
- Input for `playbooks/marketing/positioning.md` (ICP, JTBD, alternatives) and `playbooks/pm/metrics.md` (success signal)

## Related

- `playbooks/pm/intake.md` - the conversation that precedes this
- `playbooks/pm/prd.md` - the next step (Gate A)
- `playbooks/pm/prioritization.md` - when discovery yields more candidates than capacity
- `playbooks/marketing/positioning.md` - shares ICP, JTBD and alternatives
- `templates/brief.md`

---
Premise challenge and forcing questions adapted from garrytan/gstack `office-hours` (MIT).
