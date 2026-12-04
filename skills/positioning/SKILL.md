---
name: positioning
description: Use when a product or feature will be marketed and nobody has written down who it is for, what they would use instead, and why it wins - before any landing page, tagline, pitch, launch post, pricing page or SEO plan; when asked "how should we describe this", "who is this for", "what's our angle"; when copy feels generic or interchangeable with competitors; when entering a new segment; or when messaging is not converting. Gives a 10-step method from competitive alternatives to a validated messaging house.
---

# Positioning

## Overview

Positioning defines **what the product is, who it is for, and why it wins against what that customer would otherwise use**. Copy, launch, SEO topics, pricing pages, onboarding and even roadmap trade-offs are downstream of it.

**Core principle:** customers do not compare you to your vision; they compare you to their current alternative, in seconds. Start from the alternatives, not from your features.

The method is adapted from April Dunford's approach in *Obviously Awesome* (alternatives -> unique attributes -> value -> best-fit customers -> market category), plus Jobs To Be Done forces, adapted for a studio that also builds the product.

## When to Use

- Discovery phase for any M/L product or feature that will be marketed - before the PRD is approved.
- Before the first word of a landing page, tagline, pitch, launch post or pricing page.
- When the product changes direction, enters a new segment, or messaging is not converting.
- Symptoms: the homepage says "fast, easy, powerful"; three people on the team describe the product three ways; prospects ask "so how is this different from X?"; the ICP is "everyone"; copy lists features with no outcomes.

**Not for:**
- Writing the actual page copy - that is `copywriting` (it consumes this skill's output).
- Validating whether the problem exists at all - that is `product-discovery`. Positioning assumes a real problem and real users to learn from.

## The Iron Law

```
NO COPY BEFORE POSITIONING.
```

Headlines, landing pages and launch posts are written from an approved positioning doc, never from a blank page. If none exists, write it first - a one-page version takes an hour and saves a week of rewrites.

## Inputs

- `docs/superskill/brief.md`, discovery notes and the PRD (what the product actually does **today**).
- Evidence: interviews, support tickets, sales calls, competitor reviews (G2, app stores, Reddit), search queries, community threads. Customers' words beat ours. How to mine them: `references/customer-evidence.md`.
- No evidence at all? Say so in the doc, mark every claim as a hypothesis, and plan 5 interviews (`product-discovery`).

## The Process

Create a todo per step. Write into `docs/superskill/marketing/positioning.md` from `../superskill/templates/positioning.md`.

### 1. Name the competitive alternatives
What would the customer do **if this product did not exist**?
- Direct competitors (same category).
- Adjacent tools bent to the job (spreadsheets, Notion, Zapier, generic CRM).
- Manual work, hiring someone, an agency.
- Doing nothing - the status quo is the most common winner.

List 3-6. For each: why people pick it, where it hurts (with a quote if you have one). Cannot name alternatives? You have not talked to customers. Go back to `product-discovery`.

### 2. List unique attributes
What **we have and the alternatives do not** (or do markedly worse): capabilities, approach, data, expertise, business model. Concrete and verifiable: "runs fully offline", "setup is one command", "priced per project, not per seat". Delete anything every alternative also has - that is table stakes.

### 3. Map attributes to value, with proof
Ask "so what?" until you reach an outcome the customer cares about.

| Attribute | Benefit (enables) | Value (outcome) | Proof |
|---|---|---|---|
| Runs offline | Works on planes, in labs | Never lose a session to bad Wi-Fi | Airplane-mode demo video |

Group values into 2-4 **value themes**. They become the pillars.

### 4. Find the best-fit customers (ICP)
Who cares **most** about those value themes? Observable traits, not stock-photo personas:
- Context: team size, industry, stack, stage, geography, budget owner.
- Trigger events: just raised, hit a scaling pain, migrating off X, new regulation.
- Pains they already feel, in their words.
- Disqualifiers: who we should **not** sell to (they churn, or need what we will not build).

One primary ICP; at most one secondary. "Everyone" is not an ICP.

### 5. Frame the Job To Be Done
"When [situation], I want to [motivation], so I can [expected outcome]." Add functional, emotional and social dimensions, and the four forces:

| Force | Direction | Copy must |
|---|---|---|
| Push of the current situation | Toward switching | Amplify (name the pain precisely) |
| Pull of the new solution | Toward switching | Amplify (show the outcome) |
| Anxiety about the new | Against | Reduce (proof, guarantees, migration help) |
| Habit of the present | Against | Reduce (imports, familiar concepts, low effort) |

### 6. Choose the market category
The category tells buyers what to compare you to and what to assume.
- **Head-to-head** in an existing category: clear demand, must win on that category's criteria.
- **Subsegment** ("X for Y"): default for small teams; win a niche the leader serves badly.
- **New category**: only with money and time to educate the market. Usually a trap for early products.

Test: hearing the category, does a prospect correctly assume the things that make you valuable? If "project management tool" makes them expect Gantt charts you do not have, pick another frame.

### 7. Note a relevant trend (optional)
A real shift that makes the value urgent now (regulation, platform change). Do not lead with hype; "AI-powered" is not a trend, it is an attribute that still needs a "so what".

### 8. Write the positioning statement (internal, not copy)

```
For [ICP] who [trigger / pain],
[Product] is a [market category]
that [primary value].
Unlike [main alternative], we [key differentiator, with proof].
```

### 9. Build the messaging house
- **Roof:** one-line value proposition. Becomes the candidate hero headline.
- **Pillars (2-4):** one per value theme - name, one-sentence claim, supporting attributes.
- **Foundation:** proof under each pillar (metrics with date and method, customer quotes with permission, logos with permission, benchmarks, certifications held, demos). A pillar without proof is a hypothesis - label it.
- **Audience variants** if buyer and user differ, or for the secondary ICP.
- **Voice-of-customer bank:** verbatim quotes with source and date.

### 10. Validate and approve
- [ ] Read it to 3-5 people in the ICP (or check against interview notes). Can they repeat back what it is and who it is for? Do they name the same alternative you did?
- [ ] Five-second test on the roof line (show for 5 s, ask what it is and who it is for).
- [ ] Every claim traceable to a shipped capability (not roadmap).
- [ ] PM approves; disagreements logged as rulings in `.superskill/ledger.md`.

## Worked Example

Product: a CLI + web dashboard that turns merged PRs into a customer-facing changelog.

**Bad (feature-first, no alternative):**
> "ShipLog is an AI-powered, all-in-one release communication platform that helps teams seamlessly unlock the power of their changelog."

Category unclear, no ICP, no alternative, every word interchangeable.

**Good:**

Alternatives: (1) engineer writes release notes by hand in Notion at the end of the sprint; (2) nobody writes them - customers learn from support; (3) Headway/Beamer-style widgets (still manual writing); (4) raw GitHub release notes (commit-speak).

Unique attributes: drafts entries from merged PR titles/descriptions and linked issues; groups by customer-visible area; review queue in Slack; publishes to a hosted page, in-app widget and email digest.

| Attribute | Value | Proof |
|---|---|---|
| Drafts from PRs | Changelog costs minutes, not an afternoon | Pilot: 3 teams, median 6 min per weekly changelog (was ~2 h, self-reported) |
| Customer-language rewrite + review | Customers understand what changed | Side-by-side sample: commit text vs published entry |
| Multi-channel publish | Customers actually see it | Pilot team: widget seen by 41% of WAU in week 1 |

ICP: B2B SaaS teams of 5-50 engineers shipping weekly, with a PM or founder who currently writes notes by hand. Trigger: customers complain they "didn't know that shipped", or a churn interview cites it. Disqualifier: teams shipping quarterly releases with a docs team.

JTBD: "When we ship every week, I want customers to hear about improvements without me writing notes, so they see momentum and stop asking support."

Category: subsegment - "changelog tool for teams that ship weekly". Not "release communication platform" (new category, nobody searches it).

Statement:
```
For B2B SaaS teams that ship weekly and write release notes by hand,
ShipLog is a changelog tool
that drafts customer-ready entries from your merged PRs.
Unlike hand-written notes in Notion, the changelog takes minutes and goes out every week
(pilot median: 6 minutes per changelog).
```

Roof: "Your changelog, written from your merged PRs." Pillars: Minutes, not afternoons / Written for customers / Seen where customers are.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "Our competitors are X and Y" (only named products) | The real alternative is usually a spreadsheet or doing nothing. List those. |
| "It's for everyone" | Then nobody feels it is for them. Pick the ICP that cares most. |
| "We're creating a new category" | Expensive and slow. Default to a subsegment unless you can fund education. |
| "Fast, easy, powerful" | Every product says this. Name the attribute and the proof. |
| "Let's just write the landing page and see" | Iron Law. Copy without positioning drifts and contradicts itself. |
| "Customers will figure out the value" | They compare to their alternative in seconds. Make the contrast explicit. |
| "Position around the roadmap" | Position what ships. Roadmap claims become broken promises. |
| "We don't have time for interviews" | Then mark everything as hypothesis and test the roof line with 5 people this week. |

## Red Flags - STOP

- The alternatives list has no "status quo" or "manual" entry.
- A unique attribute that a competitor's homepage also claims.
- A pillar with no proof that is not labelled "hypothesis".
- The ICP has no disqualifiers.
- The category name is something nobody types into a search box and the team has no education budget.
- A claim about a feature not yet shipped.
- Positioning written without a single customer quote.

## Quick Reference

| Step | Output |
|---|---|
| 1 Alternatives | 3-6 incl. status quo, with why-chosen / where-it-hurts |
| 2 Attributes | Concrete, verifiable, not table stakes |
| 3 Value | Attribute -> benefit -> value -> proof table; 2-4 themes |
| 4 ICP | Context, triggers, pains, disqualifiers |
| 5 JTBD | Statement + four forces |
| 6 Category | Head-to-head / subsegment / new, with reasoning |
| 8 Statement | 4 lines, internal |
| 9 Messaging house | Roof, 2-4 pillars, proof foundation, VoC bank |
| 10 Validate | Repeat-back test, 5-second test, PM approval |

## Definition of Done Checklist

- [ ] 3-6 competitive alternatives, including status quo
- [ ] Unique attributes specific and verifiable
- [ ] Every value has proof or is flagged unproven
- [ ] ICP with traits, triggers and disqualifiers
- [ ] JTBD statement plus four forces
- [ ] Category chosen deliberately, with reasoning
- [ ] Positioning statement fits in 4 lines
- [ ] Messaging house: roof, 2-4 pillars, proof foundation
- [ ] Voice-of-customer bank with sources
- [ ] Approved by PM; open questions listed

## Integration

- **Before:** `product-intake`, `product-discovery` (problem, users, evidence), `writing-prds` (goals and non-goals must agree with positioning).
- **After:** `copywriting` (messaging house -> copy deck), `launch-planning` (story, channels by ICP), `seo` (ICP language -> keyword research), `growth-experiments` (activation event and pricing value metric), `content-and-social` (pillars -> content themes).
- **Related:** `deep-research` for competitor and market research with sources.
- **Shared assets:** `../superskill/templates/positioning.md`, `../superskill/templates/copy-deck.md`, `../superskill/prompts/marketing-implementer.md`.

## References

- `references/customer-evidence.md` - where to find customer language, switch-interview questions, review mining, and how to build the voice-of-customer bank.
