# Copywriting

## Purpose / When to use

Turn approved positioning into words that make the ICP understand, believe and act. The deliverable is a **copy deck**: every user-facing string for a page or flow, keyed with stable **copy keys** that frontend work orders consume. Copy is a contract, like the API spec - frontend never invents marketing copy, and marketing never edits strings directly in components.

Use for: landing pages, pricing pages, onboarding/empty states, emails, app store listings, launch posts, ads, release notes headlines.

```
IRON LAW: COPY SHIPS FROM THE DECK.
Every user-facing marketing string lives in the copy deck under a copy key.
Frontend renders keys; changes go through the deck, not the component.
```

Prerequisite: `docs/superskill/marketing/positioning.md` (see `playbooks/marketing/positioning.md`). No positioning -> write it first.

## Process

### 1. Brief the page
One paragraph: page goal (one primary conversion), audience (ICP + awareness level), traffic source (search, PH, ads, email), primary CTA, success metric (event name from `playbooks/marketing/growth.md`).

Awareness level decides the opening:
- **Unaware / problem-aware** -> lead with the problem or the outcome.
- **Solution-aware** -> lead with the differentiator vs. their alternative.
- **Product-aware** -> lead with proof, offer, pricing, the CTA.

### 2. Structure the landing page
Default order (cut sections that do not earn their place):

1. **Hero** - headline (value), subheadline (how / for whom), primary CTA, secondary CTA, product visual, optional trust line ("Used by 1,200 teams").
2. **Social proof bar** - logos or a metric. Only real ones.
3. **Problem** - the pain in the customer's words (voice-of-customer bank).
4. **Solution / how it works** - 3 steps, each with a visual.
5. **Value pillars** - one block per messaging-house pillar: claim + proof + visual.
6. **Differentiation** - "Unlike [alternative]..." or an honest comparison table.
7. **Proof** - testimonials with name/role/company, case study numbers, benchmarks, security/compliance badges.
8. **Objections / FAQ** - see step 6.
9. **Pricing teaser or offer** - or link to pricing page.
10. **Final CTA** - restate the promise, same primary CTA.
11. **Footer** - nav, legal, contact.

Visual hierarchy, layout and motion are frontend decisions - see `playbooks/frontend/ui-taste/GUIDE.md`. Copy supplies hierarchy of meaning (what matters most), not styling.

### 3. Write headlines
Write 10+ candidates, then choose. Formulas:
- **Outcome**: "[Achieve outcome] without [pain]" - "Ship a changelog without writing one".
- **Outcome + time**: "[Outcome] in [time]" - only if true and proven.
- **For whom**: "[Category] for [ICP]" - clear subsegment positioning.
- **Contrast**: "[Old way] is [pain]. [Product] is [value]."
- **Question** (problem-aware only): "Still [painful thing]?"
- **Specific number**: "Cut cloud bills 30%" - with a source.

Headline test: a stranger in the ICP can answer "what is it, is it for me, why care" within five seconds. Subheadline carries what the headline could not (mechanism, audience, category).

### 4. Voice and tone
Define once in the deck, reuse everywhere:
- **Voice** (constant): 3 traits with "this, not that" - e.g. "direct, not curt; technical, not jargon-heavy; confident, not hype".
- **Tone** (varies by context): marketing pages vs. errors vs. onboarding vs. billing emails.
- **Rules**: second person ("you"), active voice, concrete nouns, numbers over adjectives, one idea per sentence, plain words (Grade ~8 reading level for general audiences), no unexplained acronyms.
- **Banned words list**: "revolutionary", "seamless", "cutting-edge", "best-in-class", "leverage", "unlock", "supercharge" unless the deck explicitly allows them.
- Inclusive, accessible language; link text that makes sense out of context ("Read the pricing FAQ", not "click here").

### 5. Proof
Every claim needs evidence, nearest to the claim:
- Metrics with source and date ("p95 120 ms, measured 2026-11 on ...").
- Testimonials: real person, permission on file, specific outcome. Never fabricate or "illustrative" quotes.
- Logos: only with permission or public customer status.
- Demos, screenshots of the real product, benchmarks with method linked.
- Third-party: reviews, awards, certifications (only ones actually held).

Mark claims needing legal/compliance review (comparative claims, health, finance, security certifications).

### 6. Objection handling
List the top objections (from interviews, sales calls, support, competitor reviews) using the four forces from positioning: anxiety ("will it break my setup?") and habit ("we already use X"). For each: objection -> answer -> where it lives (FAQ, near CTA, pricing page, comparison). Typical: price, switching cost/migration, security/privacy, lock-in, "is this maintained?", learning curve, integration with X.

### 7. Calls to action
- One primary action per page; repeat it, do not compete with it.
- Verb + outcome: "Start free trial", "Create your first board" - not "Submit" or "Learn more" as primary.
- Reduce risk next to the button: "No credit card", "Free for 14 days", "Cancel anytime" - only if true.
- Secondary CTA for not-ready visitors: "See a 2-min demo", "Read the docs".

### 8. Write the deck with copy keys
Key format: `<page>.<section>.<element>[.<variant>]`, lowercase, dot-separated, stable once shipped - e.g. `home.hero.headline`, `home.hero.cta_primary`, `pricing.faq.q3.answer`, `onboarding.empty_state.body`. For each key: text, max length (chars), notes (tone, where shown), status (draft|approved), and variant for A/B tests (`home.hero.headline.b`). Include microcopy: buttons, form labels, validation errors, empty states, toasts, meta title/description (coordinate with `playbooks/marketing/seo.md`).

Frontend work orders list consumed keys under **Contract / Interfaces -> Consumes** (e.g. `copy-deck: home.*`). If i18n exists, the keys map 1:1 to message catalog IDs.

### 9. Review
- Read aloud; cut 20%.
- Check every claim has proof; every key fits its max length on mobile.
- Five-second test on hero; compare against positioning (does each pillar appear?).
- Accessibility: alt text written for every meaningful image key; no meaning conveyed by color alone.
- PM approves; deck status -> approved; frontend may consume.

## Checklist

- [ ] Page brief: goal, audience, awareness, source, CTA, metric event
- [ ] Section order justified; no section without a job
- [ ] 10+ headline candidates; chosen one passes five-second test
- [ ] Voice traits, tone map, banned words in the deck
- [ ] Every claim has proof or is removed
- [ ] Top objections answered where they arise
- [ ] One primary CTA, verb + outcome, risk reducer
- [ ] All strings keyed; max lengths set; alt text and meta included
- [ ] Deck approved; FE work orders reference keys

## Red flags

| Thought | Reality |
|---|---|
| "Lorem ipsum for now, copy later" | Layout built around fake copy breaks with real copy. Write the deck before or with the design. |
| "I'll tweak the text in the component" | Iron Law. Change the deck, then the key. |
| "We need a clever headline" | Clear beats clever. Clever is fine only if it is also clear. |
| "Add a testimonial so it looks credible" | Fabricated proof is deceptive and often illegal. Use real proof or none. |
| "Let's list all the features" | Features without value are noise. Map to pillars. |
| "Two CTAs of equal weight give options" | Competing CTAs reduce conversion. One primary. |
| "Our users are technical, jargon is fine" | Jargon they use is fine; jargon we invented is not. |

## Outputs

- `docs/superskill/marketing/copy-deck-<slug>.md` from `templates/copy-deck.md`.
- Objection list and headline candidates (kept in the deck appendix for future tests).
- Copy key list referenced by frontend work orders (`templates/work-order.md`).

## Related

- `playbooks/marketing/positioning.md` - source of truth for claims
- `playbooks/marketing/seo.md` - titles, descriptions, headings
- `playbooks/marketing/growth.md` - experiment variants, CTA events
- `playbooks/frontend/frontend.md`, `playbooks/frontend/ui-taste/GUIDE.md` - rendering, layout, motion
- `templates/copy-deck.md`, `templates/work-order.md`
