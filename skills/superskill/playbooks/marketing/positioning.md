# Positioning

## Purpose / When to use

Positioning defines **what the product is, who it is for, and why it wins against the alternatives that customer would otherwise use**. Every other marketing artifact (copy deck, launch plan, SEO topics, pricing page) and many product decisions (onboarding, defaults, what to build next) are downstream of it.

Use this playbook:
- At **Discover** (phase 1) for any M/L product or feature that will be marketed - before the PRD is approved.
- When the user asks for a landing page, tagline, pitch, launch, or "how should we describe this".
- When the product changes direction, enters a new segment, or messaging is not converting.

The method below is inspired by April Dunford's positioning approach (alternatives first, then unique attributes, then value, then best-fit customers, then market category), adapted for a product studio that also writes the product.

```
IRON LAW: NO COPY BEFORE POSITIONING.
Headlines, landing pages and launch posts are written from an approved positioning doc,
never from a blank page. If none exists, write it first (even a 1-page version).
```

## Inputs

- `docs/superskill/brief.md` and discovery notes (`playbooks/pm/discovery.md`): problem, users, JTBD, assumptions.
- Evidence: user interviews, support tickets, reviews of competitors, search queries, community threads. Quote real words - customers' language beats ours.
- The product itself (or the PRD): what it actually does today, not the roadmap.

## Process

### 1. Name the competitive alternatives
What would the customer do **if this product did not exist**? Not just named competitors:
- Direct competitors (same category).
- Adjacent tools bent to the job (spreadsheets, Notion, Zapier, a generic CRM).
- Manual work / hiring someone / an agency.
- Doing nothing (status quo is the most common winner).

List 3-6. For each, note why people pick it and where it hurts. If you cannot name alternatives, you have not talked to customers yet - go back to discovery.

### 2. List unique attributes
Capabilities, features, approaches, data, team expertise, or business-model properties that **we have and the alternatives do not** (or do markedly worse). Be concrete and verifiable: "runs fully offline", "setup in one command", "priced per project, not per seat". Drop anything every alternative also has - that is table stakes, not differentiation.

### 3. Map attributes -> value (with proof)
For each unique attribute, ask "so what?" until you hit an outcome the customer cares about.

| Attribute (feature) | Benefit (what it enables) | Value (outcome customer cares about) | Proof (how we show it) |
|---|---|---|---|
| Runs offline | Works on planes, in labs | Never lose a session to bad Wi-Fi | Demo video, airplane-mode test |

Group values into 2-4 **value themes**. These become the pillars of the messaging house.

### 4. Find the best-fit customers (ICP)
Who cares the most about those value themes? Define the Ideal Customer Profile by observable traits, not personas with stock photos:
- Firmographics / context (team size, industry, stack, stage, geography, budget owner).
- Trigger events (just raised, just hit a scaling pain, migrating off X, new regulation).
- Pains they already feel and the words they use for them.
- Disqualifiers (who we should **not** sell to - they churn, need features we won't build).

Primary ICP first; at most one secondary. "Everyone" is not an ICP.

### 5. Frame the Job To Be Done
Write the core JTBD statement: **"When [situation], I want to [motivation], so I can [expected outcome]."** Add the functional, emotional and social dimensions, and the forces: push of the current situation, pull of the new solution, anxiety about switching, habit of the present. Copy must amplify push + pull and reduce anxiety + habit (see `playbooks/marketing/copywriting.md`, objection handling).

### 6. Choose the market category (frame of reference)
The category tells buyers what to compare us to and what to assume. Options:
- **Head-to-head** in an existing category (clear demand, must win on the existing criteria).
- **Subsegment** of an existing category ("X for Y") - default for small teams; wins a niche the leader serves badly.
- **New category** - only with resources to educate the market; usually a trap for early products.

Test: if a prospect hears the category name, do they correctly assume the things that make us valuable?

### 7. Note relevant trends (optional)
A real trend that makes the value more urgent now (new regulation, platform shift). Do not lead with hype.

### 8. Write the positioning statement
Internal, not customer-facing copy:

```
For [ICP] who [trigger / pain],
[Product] is a [market category]
that [primary value].
Unlike [main alternative], we [key differentiator, with proof].
```

### 9. Build the messaging house
- **Roof**: one-line value proposition (the promise). Becomes the candidate hero headline.
- **Pillars** (2-4): one per value theme - name, one-sentence claim, supporting attributes.
- **Foundation**: proof points under each pillar (metrics, logos, quotes, benchmarks, certifications, demos). A pillar with no proof is a hypothesis - flag it.
- **Per-audience variants** if there is a secondary ICP or buyer vs. user split.

### 10. Validate and approve
- Read it to 3-5 people in the ICP (or check against interview notes): can they repeat back what it is and who it is for? Do they name the same alternative?
- Five-second test on the roof line.
- PM approves; disagreements are logged as rulings. Marketing review joins Gate A for L-sized work.

## Checklist

- [ ] 3-6 competitive alternatives, including status quo
- [ ] Unique attributes are specific and verifiable
- [ ] Every value has proof or is flagged as unproven
- [ ] ICP has traits, triggers and disqualifiers
- [ ] JTBD statement plus four forces
- [ ] Category chosen deliberately, with reasoning
- [ ] Positioning statement fits in 4 lines
- [ ] Messaging house: roof, 2-4 pillars, proof foundation
- [ ] Customer words quoted (voice-of-customer bank)
- [ ] Approved by PM; open questions listed

## Red flags

| Thought | Reality |
|---|---|
| "Our competitors are X and Y" (only named products) | The real alternative is usually a spreadsheet or doing nothing. List those too. |
| "It's for everyone" | Then nobody feels it is for them. Pick the ICP that cares most. |
| "We're creating a new category" | Expensive and slow. Default to a subsegment unless you can fund education. |
| "Fast, easy, powerful" | Every product says this. Name the attribute and the proof. |
| "Let's just write the landing page and see" | Iron Law. Copy without positioning drifts and contradicts itself. |
| "Customers will figure out the value" | They compare to their alternative in seconds. Make the contrast explicit. |
| "We'll position around the roadmap" | Position what ships. Roadmap claims become broken promises. |

## Outputs

- `docs/superskill/marketing/positioning.md` from `templates/positioning.md`.
- Voice-of-customer bank (quotes with source) inside the same doc.
- Inputs handed to `playbooks/marketing/copywriting.md` (messaging house -> copy deck) and `playbooks/marketing/launch.md` (story, channels by ICP).

## Related

- `playbooks/pm/discovery.md` - problem, users, assumptions
- `playbooks/pm/prd.md` - goals and non-goals should agree with positioning
- `playbooks/marketing/copywriting.md` - turns the messaging house into a copy deck
- `playbooks/marketing/launch.md`, `playbooks/marketing/growth.md`, `playbooks/marketing/seo.md`
- `templates/positioning.md`, `templates/copy-deck.md`
