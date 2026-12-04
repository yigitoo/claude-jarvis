# Copywriting

**Purpose:** turn the approved positioning into words people read, believe and act on - and hand those words to frontend as a **copy deck** with stable keys, so pages are built against real copy, not lorem ipsum.

**Owner:** Marketing. **Phase:** 3 Design (deck frozen with the contract) -> 5 Build (polish) -> 7 Launch.
**Output:** `docs/superskill/marketing/copy-deck-<slug>.md` (template: [`../../templates/copy-deck.md`](../../templates/copy-deck.md)).

## When to use

- Landing pages, pricing pages, onboarding, empty states, emails, app store / directory listings, launch posts.
- Any frontend work order that renders user-facing words the PM cares about.
- "Rewrite this", "make the copy better", "what should the headline say".

## The Iron Law

```
COPY COMES FROM THE POSITIONING DOC, AND EVERY CLAIM HAS A SOURCE.
```

No positioning doc? Stop and run `positioning.md` first (a 30-minute lite version is fine for S work). No source for a number, logo or quote? It does not ship.

## The copy deck is a contract

Frontend and marketing work in parallel the same way frontend and backend do: against a frozen contract.

- Every string has a **stable key**: `<page>.<section>.<element>`, e.g. `home.hero.headline`, `pricing.faq.q3.answer`, `onboarding.step2.cta`.
- Frontend work orders list the keys they consume under *Contract and interfaces -> Consumes*. Components render keys; they do not invent copy.
- The deck states limits per key when layout depends on it (`max 60 chars`, `2 lines on mobile`).
- Changing a key's meaning after freeze is a contract change: tell the PM, bump the deck's version, note it in the ledger.
- Where the app uses i18n, the keys become the message IDs (see [`../frontend/frontend.md`](../frontend/frontend.md)).

## Landing page structure (default order)

Adapt to the product, but start here and justify deviations:

1. **Hero** - headline (the promise), subheadline (for whom + how), primary CTA, optional secondary CTA, product visual (real screenshot or demo, not abstract art).
2. **Social proof strip** - only real logos/quotes/numbers you have permission to use. If you have none, skip it or show something verifiable (open-source stars, a public changelog, "built by ...").
3. **Problem** - the situation and pain in the customer's words (from interviews/JTBD).
4. **Solution / how it works** - 3 steps or 3 pillars from the messaging house.
5. **Features -> benefits** - each feature tied to the outcome it produces.
6. **Proof** - case study, demo video, numbers with sources, testimonials with full names/roles (with consent).
7. **Objection handling** - comparison with the main alternative, security/privacy, pricing clarity, migration effort.
8. **Pricing teaser or pricing** (see [`growth.md`](growth.md) for pricing pages).
9. **FAQ** - from the objections list; real questions, real answers.
10. **Final CTA** - restate the promise; same primary action as the hero.

One primary action per page. Secondary actions must not compete visually (visual decisions: [`../frontend/ui-taste/GUIDE.md`](../frontend/ui-taste/GUIDE.md)).

## Headlines

Write 10+ candidates, then pick. Useful shapes:

- **Outcome + audience:** "Ship release notes your customers actually read" / "Payroll for teams of 5 to 50".
- **Before -> after:** "From 40 tabs to one inbox".
- **Category + differentiator:** "The <category> that <unique value>".
- **Problem named:** "Stop losing leads in shared inboxes".
- **Specific number** - only if sourced: "Setup in under 5 minutes" (and it must be true).

Tests: Would the ICP understand it in 5 seconds? Could a competitor say it truthfully? (If yes, sharpen.) Does it promise something the product delivers on first use?

## Voice and style

- Use the voice pairs from the positioning doc ("confident, not hype").
- Write for one reader. Second person. Active voice. Short sentences. Concrete nouns.
- Customer words over internal jargon. Use the vocabulary from interviews and support tickets.
- Specific beats clever. Clarity beats wordplay in headlines; wit belongs in microcopy if the voice allows it.
- CTA text says what happens: "Start free trial", "Book a 20-min demo", not "Submit" or "Learn more".
- Microcopy: errors say what happened and how to fix it; empty states say what to do next; buttons are verbs.

## Proof and the anti-slop rules

Never ship:
- Fake or placeholder customer logos, testimonials, ratings, user counts, "trusted by thousands".
- Invented statistics or unsourced percentages.
- Stock-photo "customers" presented as real people.
- Claims of compliance or certification the product does not hold.
- Superlatives you cannot defend ("the best", "the fastest") - comparative advertising rules exist in many jurisdictions.

When proof is missing, say what to collect in the deck (`proof.todo`) and design the page so it works without it.

## Objection handling

From the positioning doc's objections list, write for each: the objection in the customer's words, the honest answer, and the proof. Place each where it arises (pricing objections next to pricing, security near signup, migration near the CTA) and collect the rest in the FAQ.

## Process

1. Read positioning, PRD and the relevant work orders. List the pages/surfaces and the keys each needs.
2. Draft the deck: headline candidates, then section copy, then microcopy.
3. Self-review with the checklist below; read it aloud.
4. PM review (scope and promises), then freeze the deck with the contract at Gate B.
5. During build, frontend reports layout problems (too long, wraps badly) as deck change requests - marketing edits the deck, not the component.
6. Before launch: final proofread in the real UI on mobile and desktop.

## Checklist

- [ ] Every key follows `<page>.<section>.<element>` and is listed in a work order
- [ ] Headline passes the 5-second and "competitor could say it" tests
- [ ] One primary CTA per page; CTA text states the outcome
- [ ] Every number, logo, quote and certification has a source and permission
- [ ] Objections from positioning are answered on the page
- [ ] Voice matches the positioning doc
- [ ] Length limits stated for layout-sensitive keys
- [ ] Accessibility: link text meaningful out of context, alt text for informative images, no meaning carried only by color or emoji
- [ ] Legal/claims reviewed by the user where regulated (health, finance, privacy)

## Red flags

| Thought | Reality |
|---|---|
| "Use lorem ipsum, copy later" | Layouts built for fake copy break on real copy. Freeze the deck at Gate B. |
| "Add some testimonials to make it look real" | That is fabrication. Collect real ones or leave the section out. |
| "Revolutionary, seamless, cutting-edge" | Empty adjectives. Name the outcome. |
| "The designer will tweak the wording in the component" | Copy lives in the deck; components render keys. |
| "Feature list is enough" | Features without outcomes don't sell. Tie each to a benefit. |
| "Two CTAs of equal weight to be safe" | Competing actions reduce both. Pick one. |

## Links

- Source: [`positioning.md`](positioning.md). Consumers: [`../frontend/frontend.md`](../frontend/frontend.md), [`../frontend/ui-taste/GUIDE.md`](../frontend/ui-taste/GUIDE.md).
- Next: [`launch.md`](launch.md), [`seo.md`](seo.md) (titles/meta use the deck), [`growth.md`](growth.md) (experiments on copy).
- Planning: [`../pm/planning.md`](../pm/planning.md) (work orders consume deck keys).
