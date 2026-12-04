# Positioning

**Purpose:** decide what the product is, who it is for, what it beats, and why it wins - before anyone writes a headline, a landing page or a PRD goal. Positioning is a product decision that marketing writes down, not a coat of paint added at launch.

**Owner:** Marketing, with the PM. **Phase:** 1 Discover (first draft), revisited at 2 Define and 7 Launch.
**Output:** `docs/superskill/marketing/positioning.md` (template: [`../../templates/positioning.md`](../../templates/positioning.md)).

## When to use

- Any L-sized work (new product, MVP, relaunch). Mandatory before `copywriting.md`, `launch.md` or a landing page work order.
- M-sized features that change who the product is for, or that will be announced.
- The user asks "how do I describe this", "who is this for", "why would anyone switch", "what's our pitch".
- Copy keeps getting rewritten and nobody can say why one version is better: the positioning is missing.

Skip for XS/S internal changes.

## The Iron Law

```
NO COPY, NO LANDING PAGE, NO LAUNCH PLAN WITHOUT A WRITTEN POSITIONING DOC THE PM HAS APPROVED.
```

Headlines written without positioning are guesses, and guesses get A/B tested forever.

## Inputs

- The brief and discovery notes (`../pm/intake.md`, `../pm/discovery.md`): problem, users, JTBD, assumptions.
- Evidence about real customers: interviews, support tickets, reviews of competitors, sales notes, usage data. If there is none, say so and mark every claim as an assumption to test.
- The user's own words about why they are building this.

## Process

Work through the components in this order. The order is from April Dunford's *Obviously Awesome*: alternatives come first, because value only exists relative to what customers would do otherwise.

1. **Competitive alternatives.** What would the best-fit customer do if this product did not exist? List what they actually use today: a spreadsheet, an intern, a big-suite tool, doing nothing. Direct competitors are only part of the list. "Do nothing / live with it" is almost always on it.
2. **Unique attributes.** What can this product do (or be) that the alternatives cannot? Features, architecture, business model, expertise, speed, price, integrations. Only list what is true today or committed in the PRD.
3. **Value.** For each unique attribute, answer "so what?" until you reach a customer outcome. Attribute -> benefit -> value. Group attributes that deliver the same value into one theme. Prefer outcomes you can show (time saved, errors avoided, revenue made) over adjectives.
4. **Best-fit customers (ICP).** Who cares a lot about that value? Describe the segment by characteristics that make them care: company size/stage, role, workflow, trigger event, tools they already use, budget owner. Be narrow. "Everyone who writes code" is not an ICP.
5. **Market category.** The frame of reference that makes the value obvious. Options: an existing category (win head-on), a subcategory (win a niche of an existing one), or a new category (only if you can afford to educate the market). Pick the one where your strengths are the default criteria.
6. **Relevant trends (optional).** Only if a real, current trend makes the product more urgent for this ICP. Never lead with a buzzword.

Then write:

7. **Jobs to be done.** For the ICP, 1-3 jobs in the form: *When <situation>, I want to <motivation>, so I can <expected outcome>.* Include the functional, emotional and social side when they matter. Link to the PRD's JTBD section rather than duplicating it.
8. **Positioning statement** (internal, not copy):
   > For **<ICP>** who **<trigger / need>**, **<product>** is a **<category>** that **<key value>**. Unlike **<primary alternative>**, it **<main differentiator>**.
9. **Messaging house:**
   - Roof: one-line value proposition (the promise).
   - Pillars: 3 value themes (max 4), each with a short claim.
   - Foundation: proof points under each pillar (demos, numbers you can source, customer quotes you actually have, architecture facts, certifications).
   - Voice: 3-5 adjectives with "this, not that" pairs (e.g. "direct, not curt").
10. **Objections and answers.** The top 5 reasons the ICP would say no, and the honest answer to each. These feed the FAQ and objection-handling copy in `copywriting.md`.

## Validate before you approve

- Read the statement to someone who matches the ICP (or have the user do it). Do they restate the value in their own words?
- Five-second test on the roof line: can a stranger say what it is and who it is for?
- Check each pillar against the alternatives list. If a competitor can say the same sentence truthfully, it is not a differentiator - it is table stakes; move it to the foundation.
- Check every proof point has a source. No source -> remove it or mark it "to collect".

## Checklist

- [ ] Alternatives include "do nothing" and the non-obvious substitutes customers actually use
- [ ] Every unique attribute is true today or committed in the PRD
- [ ] Each value theme is an outcome, not a feature
- [ ] ICP is narrow enough that you could list 20 real companies or people who fit
- [ ] Category chosen deliberately, with the reason written down
- [ ] Positioning statement fits in two sentences
- [ ] 3 (max 4) pillars, each with at least one sourced proof point
- [ ] Voice defined with "this, not that" pairs
- [ ] Top objections listed with honest answers
- [ ] PM approved; linked from the PRD and the brief

## Red flags

| Thought | Reality |
|---|---|
| "Our ICP is everyone" | Then the copy will speak to no one. Pick the segment that cares most today; expand later. |
| "We have no competitors" | Customers always have an alternative, even if it is a spreadsheet or doing nothing. |
| "Let's lead with AI-powered / blazing fast / all-in-one" | Adjectives are not value. What outcome does it produce for whom? |
| "We'll figure out positioning after launch" | You will launch the wrong message to the wrong people and learn little. |
| "Add a pillar for every feature" | More than 4 pillars means no pillars. Group by value. |
| "Use a big customer logo as proof" | Only with permission and a real relationship. No fake or aspirational logos. |
| "New category sounds bigger" | New categories need years of education. Choose it only on purpose. |

## Outputs and handoffs

- `docs/superskill/marketing/positioning.md` - the doc above.
- PRD: goals and non-goals reference the ICP and value themes (`../pm/prd.md`).
- Copy deck: the messaging house is the source for every headline (`copywriting.md`).
- Launch plan: channels chosen by where the ICP actually is (`launch.md`).
- Growth: activation is defined as the moment the ICP first gets the roof-line value (`growth.md`).

## Links

- PM: [`../pm/discovery.md`](../pm/discovery.md), [`../pm/prd.md`](../pm/prd.md)
- Next: [`copywriting.md`](copywriting.md), [`launch.md`](launch.md), [`seo.md`](seo.md), [`growth.md`](growth.md)
- Further reading: April Dunford, *Obviously Awesome* (2019); Clayton Christensen et al. on Jobs to be Done.
