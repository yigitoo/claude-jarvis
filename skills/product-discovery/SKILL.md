---
name: product-discovery
description: Use when deciding whether something is worth building or what to build first - a new product, MVP, big bet, "is this worth it", "what should we build", "who is this for", "validate the idea", or an approved L-size intake that needs problem, users, competitors and assumptions worked out before a PRD. Gives the problem statement, named user and ICP, jobs to be done, ranked demand evidence, alternatives table, riskiest-assumption map with cheap falsifiable tests, and the brief that the PRD, positioning and metrics read.
---

# Product Discovery

## Overview

Discovery works out whether the problem is real, who has it, what they do about it today, and which assumptions could sink the plan - before a PRD commits anyone to a solution.

**Core principle:** discovery is diagnosis, not encouragement. Behavior beats opinion, the status quo is the real competitor, and the riskiest assumption gets tested first and cheaply.

Phase 1 of the superskill pipeline. Output: `docs/superskill/brief.md`, which `writing-prds`, `positioning` and `product-metrics` all read.

## When to use

- **L** work (new product, MVP, big bet) after `product-intake`, before `writing-prds`.
- PM-only requests: "plan / roadmap / what should we build / is this worth building / who would pay for this".
- **M** work gets a compressed pass: problem statement, user, riskiest assumption, alternatives - 10-20 lines in the brief.
- Learning or prototype projects (an accounting-class tool, an RL experiment): a light pass - who is the user (often the user themself), what do they need to be able to do or understand, what is the narrowest version that teaches the most. Skip ICP and market sizing.

**Do not use** for XS/S work, bugs, or when an approved brief already covers the question (update it instead).

## The Iron Law

```
NO PRD WITHOUT A NAMED USER, A STATUS-QUO WORKAROUND, AND A RISKIEST ASSUMPTION
WITH A TEST THAT COULD PROVE IT WRONG.
If you cannot name who has the problem and what they do about it today,
you do not know what you are building yet.
```

## The process

Create a todo per step. For M work run steps 1, 2 (primary user only), 5, 6 and 9.

### 1. Problem statement - no solution words

```
<Who> struggles to <job/outcome> when <situation>, because <cause>.
Today they <workaround>, which costs them <time/money/risk>.
We know this because <evidence: observed behavior, data, quotes>.
```

Push vague terms until measurable. "Seamless onboarding" is a feeling; "38% of signups never create a first project" is a problem. If the statement contains a feature name ("needs a dashboard"), rewrite it - that is a solution.

### 2. Users, ICP, anti-persona

- **Primary user:** role, context, and the consequence - what gets them promoted or fired (B2B), what ruins their day (consumer), what weekend project gets unblocked (hobby, open source), what exam or skill is at stake (learning).
- **Buyer vs user vs blocker** (B2B): who pays, who uses, who can say no (security, procurement, IT).
- **ICP:** traits that predict fit - size, industry, stack, trigger event ("just hired their first accountant"). `positioning` reuses this.
- **Anti-persona:** who this is explicitly *not* for. Saying no sharpens every later decision.

"SMBs" or "developers" is a filter, not a user. Ask for a person.

### 3. Jobs to be done

```
When <situation>, I want to <motivation>, so I can <expected outcome>.
```

1-3 jobs. For each: functional, emotional and social dimensions, and the **four forces**:

| Force | Direction | Example (invoicing) |
|---|---|---|
| Push of the current situation | toward change | "I lost EUR 3k to a client who forgot" |
| Pull of the new solution | toward change | "Reminders go out without me" |
| Anxiety about switching | against | "Will clients think I'm pushy?" |
| Habit of the present | against | "My spreadsheet works, mostly" |

A job with weak push and strong habit will not convert, however good the product. Anxiety you can design for (preview the reminder email); habit you must out-value.

### 4. Evidence of demand - ranked

| Strongest | | | | | Weakest |
|---|---|---|---|---|---|
| Paying / prepaid | Signed or priced commitment | Repeated unprompted use | Complaint when it broke | Waitlist / signups | "Sounds interesting" |

Ask: has anyone used it (or a hacked version) without being asked? Did anyone complain when it broke? If all evidence sits at the weak end, say so plainly and make the first milestone a **demand test**, not a platform.

### 5. Alternatives and competitors

The status quo - the spreadsheet, the Slack thread, the intern, doing nothing - is always on the list.

| Alternative | Type | What users like | What hurts | Price | Why they would switch |
|---|---|---|---|---|---|
| Spreadsheet + calendar reminders | status quo | free, flexible | forgets, no payment link | 0 | only if setup takes < 10 min |
| <Named SaaS> | direct | ... | ... | <cited> | ... |

Research on the web when available; cite every source; never invent market sizes, prices or benchmarks - write "unknown" instead. If "nothing" is the current solution, the pain may be too small to act on; test that before building.

### 6. Assumptions map - riskiest first

List every belief the plan depends on, then sort by importance (H/M/L) and evidence (H/M/L). High importance + low evidence = riskiest = first.

| # | Assumption | Type | Imp. | Evid. | Cheapest test | Kill / continue line (with date) |
|---|---|---|---|---|---|---|
| 1 | Freelancers will connect Stripe | Viability | H | L | Fake-door "Connect Stripe" button, 2 weeks | < 10% click-through by 2026-12-18 -> drop payment links, ship manual "mark paid" |
| 2 | Clients don't mind 3 reminders | Desirability | H | M | Concierge: send reminders by hand for 5 users | > 1 complaint per 20 reminders -> cut to 2 |
| 3 | Webhooks are reliable enough | Feasibility | M | M | 1-day spike against Stripe test mode | Missed events after retries -> add polling reconciliation |

Types: **desirability** (do they want it), **viability** (does it pay / fit the business), **feasibility** (can we build and run it), **usability** (can they use it). Every riskiest assumption gets the cheapest test that could prove it wrong, with a falsifiable line and a date. Test catalogue, interview guide and sample-size sanity: `references/assumption-tests.md`.

### 7. Challenge the premise

Ask once and answer honestly (full bank: `../product-intake/references/premise-challenge.md`):

1. **Right problem?** Could a different framing be dramatically simpler or more valuable?
2. **Do nothing?** What actually happens if this is never built?
3. **Existing leverage?** What in the codebase, platform or market already solves part of it?
4. **Narrowest wedge?** The smallest thing someone would use (or pay for) this week.
5. **Future fit?** Does this get more essential or less as the world changes?

Write the premises as a numbered list and ask the user whether they hold. If you see a better product inside the request, propose it as an option with its trade-off; the user decides.

### 8. Forcing questions (only where unknown)

One at a time, only where the answer is not already known:

- "What is the strongest evidence that someone would be upset if this disappeared tomorrow?"
- "What are they doing right now to solve it, even badly? What does that cost them?"
- "Name the person who needs this most. What happens to them if it stays unsolved?"
- "What is the smallest version someone would use this week?"
- "Have you watched someone use it, or the workaround, without helping? What surprised you?"

If the user wants to skip ahead, ask the two that matter most for their stage, then proceed. Never ask a third time.

### 9. Write the brief

`node ../superskill/scripts/new.mjs brief "<product>"` -> `docs/superskill/brief.md` from `../superskill/templates/brief.md`. Sections:

1. Problem statement
2. Users, ICP, anti-persona
3. Jobs to be done with forces
4. Evidence of demand (ranked) and gaps
5. Alternatives table (with sources)
6. Assumptions map, riskiest first, tests and kill lines
7. Premises, as confirmed
8. Chosen approach (from intake) and why
9. Success signal - one measurable outcome and date (feeds `product-metrics`)
10. Open questions, each with an owner

1-2 pages. A brief nobody reads is worse than none. Worked example: `references/brief-example.md`.

## Worked example - good vs bad

User: "I want to build an AI tool that helps freelancers with their finances."

<Bad>
"Great idea - the freelance economy is booming! Key features could be expense tracking, invoicing, tax estimates and AI insights. Competitors like X and Y exist but none do AI well. Shall I write the PRD?"
Cheerleading, a feature list instead of a problem, an unsourced market claim, no named user, no status quo, no assumption, and a jump straight to the PRD.
</Bad>

<Good>
"Before features: which part of a freelancer's finances hurts enough that they would change what they do today? In the app's own data, 41% of invoices are paid late - is getting paid the pain, or is it taxes, or expenses? The answer decides whether this is an invoicing product or a bookkeeping one."
Then, once the user answers: problem statement with that evidence, a named primary user and anti-persona, the spreadsheet-and-calendar status quo in the alternatives table, the assumptions map with "freelancers will connect Stripe" as the riskiest row and a two-week fake-door test with a kill line, and the premises listed for confirmation. Full result: `references/brief-example.md`.
</Good>

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Everyone needs this" | Then you cannot find anyone. Name one person. |
| "We got 500 waitlist signups" | Interest is not demand. What did anyone *do* or pay? |
| "There are no competitors" | The status quo always competes. Or the pain is too small. |
| "We need the full platform before anyone can use it" | Usually means the value is unclear. Find the wedge. |
| "Research after we start building" | The riskiest assumption decides whether there is anything to build. |
| "The market grows 20% a year" | Every competitor can cite that. What is *your* thesis? |
| "I'll put a plausible number in, it's just a draft" | Invented numbers survive into PRDs and decks. Write "unknown" and how to find out. |
| "A survey will tell us" | Surveys measure opinions. Behavior and money measure demand. |
| "That's an interesting idea" | Take a position and say what evidence would change it. |

## Red flags - STOP

- The problem statement names a feature.
- The user is a category ("SMBs", "students", "developers").
- No row in the alternatives table says "status quo".
- An assumption test has no kill line or no date.
- A market number, price or benchmark has no source.
- You are writing the PRD and the brief has no riskiest assumption.

## Quick reference

| Output | Format | Owner of next use |
|---|---|---|
| Problem statement | Who / job / situation / cause / workaround / cost / evidence | `writing-prds` summary |
| ICP + anti-persona | Traits + trigger event | `positioning` |
| JTBD + forces | When / I want / so I can + 4 forces | `writing-prds` stories, `copywriting` |
| Alternatives | Table incl. status quo, cited | `positioning` |
| Assumptions map | Sorted, test + kill line + date | `prioritizing-work` (MVP cut), `growth-experiments` |
| Success signal | Metric + target + date | `product-metrics` |

## Integration

- **Before:** `product-intake` (approved design, chosen approach).
- **After:** `writing-prds` (Gate A); `prioritizing-work` when discovery yields more candidates than capacity; `positioning` (shares ICP, JTBD, alternatives); `product-metrics` (success signal); `deep-research` for heavy market or literature research.
- **Assets:** `../superskill/templates/brief.md`, `../superskill/scripts/new.mjs`.
- **References:** `references/assumption-tests.md`, `references/brief-example.md`.

---
Premise challenge and forcing questions adapted from garrytan/gstack `office-hours` (MIT).
