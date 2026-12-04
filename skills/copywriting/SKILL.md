---
name: copywriting
description: Use when writing or reviewing any user-facing words - landing pages, hero headlines, pricing pages, onboarding and empty states, error messages, emails, app store listings, launch posts, ads, CTAs, meta titles - or when copy sounds generic, hype-heavy or "AI-written", when a frontend component contains hard-coded marketing strings, or when someone asks for "a better headline". Gives the copy-deck contract with stable copy keys, a landing-page structure, headline method, proof and objection rules, and an anti-slop pass.
---

# Copywriting

## Overview

Copy turns approved positioning into words that make the ideal customer **understand, believe and act**. The deliverable is a **copy deck**: every user-facing string for a page or flow, keyed with stable copy keys that frontend work orders consume.

**Core principle:** clear beats clever, specific beats impressive, and every claim carries its proof. Copy is a contract like an API spec - frontend never invents marketing copy, and marketing never edits strings inside components.

## When to Use

- Landing, pricing, feature, comparison and docs-home pages.
- Onboarding, empty states, errors, toasts, confirmations (microcopy).
- Emails, app store listings, launch posts, ads, release-note headlines.
- Reviewing existing copy that "doesn't convert" or "sounds like AI".
- Symptoms: "Unlock seamless collaboration"; "Get started" as the only CTA; lorem ipsum in a PR; three CTAs of equal weight; testimonials nobody can trace; strings hard-coded in JSX.

**Not for:** deciding who the product is for or what it claims - that is `positioning` (prerequisite). Visual hierarchy, layout and motion - `ui-taste`. Social posting cadence - `content-and-social`.

## The Iron Law

```
COPY SHIPS FROM THE DECK.
```

Every user-facing marketing string lives in the copy deck under a copy key. Frontend renders keys. Changes go through the deck, then the key - never directly in the component.

Prerequisite: `docs/superskill/marketing/positioning.md`. No positioning -> run `positioning` first, even a one-page version.

## The Process

Create a todo per step. Deck file: `docs/superskill/marketing/copy-deck-<slug>.md` from `../superskill/templates/copy-deck.md`.

### 1. Brief the page
One paragraph: page goal (one primary conversion), audience (ICP + awareness level), traffic source, primary CTA, success metric (event name from the tracking plan - `growth-experiments`).

Awareness level decides the opening (Eugene Schwartz's awareness stages):

| Awareness | Visitor knows | Open with |
|---|---|---|
| Unaware | Nothing about the problem | A recognizable situation or outcome |
| Problem-aware | The pain, not solutions | The pain in their words, then the outcome |
| Solution-aware | Solutions exist, not yours | Your differentiator vs their alternative |
| Product-aware | You, not convinced | Proof, offer, pricing, risk reducers |
| Most aware | Ready | The offer and the CTA |

Traffic source sets awareness: Show HN visitors are solution-aware skeptics; branded search is product-aware; a cold ad is problem-aware at best.

### 2. Structure the page
Default landing-page order and the job of each section: `references/landing-page-anatomy.md`. Cut any section that does not do a job for this page.

### 3. Write headlines
Write **at least 10 candidates** from different formulas, then choose. Formulas, examples and the scoring rubric: `references/headline-formulas.md`.

Headline test: a stranger in the ICP answers "what is it, is it for me, why care" within five seconds. The subheadline carries what the headline could not (mechanism, audience, category).

### 4. Set voice and tone (once per product)
- **Voice** (constant): 3 traits as "this, not that" - "direct, not curt; technical, not jargon-heavy; confident, not hype".
- **Tone** (varies): marketing pages vs errors vs onboarding vs billing emails.
- **Rules:** second person, active voice, concrete nouns, numbers over adjectives, one idea per sentence, plain words (around grade 8 for general audiences), sentence case for headings and buttons, no unexplained acronyms.
- **Banned words** in the deck (below, anti-slop).

### 5. Attach proof to every claim
Proof sits next to the claim it supports.
- Metrics with source, date and method ("p95 120 ms, measured 2026-11 on 10k requests from eu-west").
- Testimonials: real person, written permission on file, specific outcome. **Never fabricate or write "illustrative" quotes.**
- Logos: only with permission or public customer status.
- Real product screenshots and demos; benchmarks with the method linked.
- Third-party reviews, awards, certifications actually held.

Flag for legal/compliance review: comparative claims ("faster than X"), health, finance, security certifications, "free" with conditions, pricing. Deceptive claims and fake reviews are illegal in many jurisdictions (e.g. US FTC rules on fake reviews and testimonials, EU unfair commercial practices rules).

### 6. Handle objections where they arise
List the top objections from interviews, sales calls, support and competitor reviews - mostly **anxiety** ("will it break my setup?") and **habit** ("we already use X") from the positioning forces. For each: objection -> answer -> location (near CTA, FAQ, pricing, comparison).

Typical: price, switching cost, migration, security/privacy, lock-in and data export, "is this maintained?", learning curve, integration with X.

### 7. Write CTAs
- One primary action per page; repeat it, do not compete with it.
- Verb + outcome: "Start free trial", "Create your first board", "Import from Jira". Not "Submit" or "Learn more" as primary.
- Risk reducer next to the button, only if true: "No credit card", "Free for 14 days", "Cancel anytime".
- One secondary CTA for not-ready visitors: "See a 2-minute demo", "Read the docs".

### 8. Key every string
Key format: `<page>.<section>.<element>[.<variant>]` - lowercase, dot-separated, stable once shipped. Examples: `home.hero.headline`, `home.hero.cta_primary`, `pricing.faq.q3.answer`, `onboarding.empty_state.body`, `home.hero.headline.b` (experiment variant).

Per key: text, max length (chars, checked on mobile), notes (tone, where shown), status (`draft` | `approved`). Include microcopy: buttons, labels, validation errors, empty states, toasts, alt text, meta title/description (with `seo`).

Frontend work orders list consumed keys under Contract / Interfaces -> Consumes (`copy-deck: home.*`). With i18n, keys map 1:1 to message IDs.

### 9. Run the anti-slop pass
Below. More than two hits -> rewrite from the specific thing, not by swapping synonyms.

### 10. Review and approve
- [ ] Read aloud; cut 20%.
- [ ] Every claim has proof or is removed; every key fits its max length on a 360 px screen.
- [ ] Five-second test on the hero with someone outside the team.
- [ ] Each messaging-house pillar appears; nothing contradicts positioning.
- [ ] Alt text for every meaningful image key; no meaning by color alone.
- [ ] PM approves; deck status -> approved; frontend may consume.

## Anti-slop Rules

Aligned with section 2 "Copy tells" of `../ui-taste/references/anti-slop.md` (same list, same fixes). Its scanner (`node ../ui-taste/scripts/slop-scan.mjs`) catches the greppable hype words in code; this pass covers the deck.

**Banned words** (unless the deck explicitly allows one, with a reason): unlock, elevate, seamless, revolutionize/revolutionary, supercharge, empower, streamline, transform, effortless, next-gen, cutting-edge, best-in-class, game-changer, harness, leverage, unleash, skyrocket, "the power of", "take X to the next level", delve, robust (unless about systems, with a number).

**Banned patterns:**
- Vague benefit soup: "Powerful features. Intuitive design. Built for teams." (adjectives, no nouns).
- Theater phrases: "Built for the way you work", "Meet your new...", "The future of...", "Your all-in-one solution", "Get started in seconds".
- Title Case Everything on headings and buttons.
- Exclamation marks as default volume ("Saved successfully!").
- Generic CTAs ("Get started", "Learn more") as the only actions.
- "It's not just X, it's Y"; rhetorical question + answer pairs; every list exactly three items.
- Hedged nothing: "can help you potentially improve".
- Lorem ipsum, "John Doe", "Acme Inc" in anything shipped - use real domain content or obvious `[placeholder]` markers.

**Do instead:** name the object and the outcome; use the customer's words from the VoC bank; put the number in; first sentence names category and difference ("X is a [category] that [specific difference]").

<Bad>
```
Unlock Seamless Collaboration
Supercharge your workflow with our powerful, intuitive all-in-one platform.
[Get Started]  [Learn More]
```
</Bad>

<Good>
```
Comment on any line of a pull request without leaving the diff
Review threads stay attached to the code as it changes. Works with GitHub and GitLab.
[Install the GitHub app]   See a 90-second demo
No credit card. Free for public repos.
```
</Good>

## Microcopy Patterns

| Situation | Pattern | Example |
|---|---|---|
| Error | What happened + why (if useful) + what to do | "Card declined by your bank. Try another card or contact your bank." |
| Empty, first use | What goes here + primary action | "No projects yet. Create one to start tracking releases." |
| Empty, no results | Echo query + way out | "No results for 'invoce'. Check spelling or clear filters." |
| Success | Confirm + consequence | "Invite sent. Maya can join until Dec 11." |
| Destructive confirm | Name the object + consequence + specific verb | "Delete 'Q4 roadmap'? This removes 14 cards. [Delete board] [Cancel]" |
| Button | Verb + object | "Save changes", "Send invite" - never "OK"/"Submit" for consequential actions |
| Loading > 2 s | Say what is happening | "Importing 1,240 issues..." |

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "Lorem ipsum for now, copy later" | Layout built around fake copy breaks with real copy. Write the deck before or with the design. |
| "I'll tweak the text in the component" | Iron Law. Change the deck, then the key. |
| "We need a clever headline" | Clever is fine only if it is also clear. Clear wins the five-second test. |
| "Add a testimonial so it looks credible" | Fabricated proof is deceptive and often illegal. Real proof or none. |
| "List all the features" | Features without value are noise. Map them to pillars. |
| "Two equal CTAs give options" | Competing CTAs split attention. One primary. |
| "Our users are technical, jargon is fine" | Jargon they use is fine; jargon we invented is not. |
| "The model wrote it, it reads fine" | Fluent is not specific. Run the anti-slop pass. |

## Red Flags - STOP

- Writing copy and no positioning doc exists.
- A string in a component that is not in the deck.
- A number without a source, a quote without permission, a logo without permission.
- Only one headline candidate.
- The hero could describe a competitor's product unchanged.
- More than two anti-slop hits in a section.
- A key renamed after shipping (breaks analytics variants and translations).

## Quick Reference

| Element | Rule |
|---|---|
| Headline | Value for the ICP; passes 5-second test; 10+ candidates |
| Subheadline | Mechanism / audience / category the headline lacked |
| Primary CTA | Verb + outcome; one per page; risk reducer if true |
| Proof | Next to the claim; source, date, permission |
| Objections | Answered where they arise |
| Keys | `<page>.<section>.<element>[.<variant>]`, stable |
| Voice | 3 "this, not that" traits; sentence case; no banned words |

## Definition of Done Checklist

- [ ] Page brief: goal, audience, awareness, source, CTA, metric event
- [ ] Section order justified; no section without a job
- [ ] 10+ headline candidates; chosen one passed a five-second test
- [ ] Voice traits, tone map, banned words in the deck
- [ ] Every claim has proof or is removed; legal flags raised
- [ ] Top objections answered where they arise
- [ ] One primary CTA, verb + outcome, risk reducer
- [ ] All strings keyed with max lengths; alt text and meta included
- [ ] Anti-slop pass: at most two hits, each justified
- [ ] Deck approved; frontend work orders reference keys

## Integration

- **Before:** `positioning` (required), `product-discovery` (VoC).
- **With:** `seo` (titles, descriptions, headings are copy keys), `ui-taste` (layout and visual hierarchy of the page), `growth-experiments` (variants as `.b` keys, CTA events).
- **After:** `frontend-architecture` (renders keys), `launch-planning` (posts and listings), `content-and-social` (reuses voice and anti-slop rules).
- **Shared assets:** `../superskill/templates/copy-deck.md`, `../superskill/templates/work-order.md`, `../superskill/prompts/marketing-implementer.md`, `../ui-taste/references/anti-slop.md`.

## References

- `references/landing-page-anatomy.md` - section-by-section landing page with the job of each section, a full worked deck excerpt, pricing and comparison page variants.
- `references/headline-formulas.md` - formulas with good/bad examples, a scoring rubric, five-second test protocol, and subheadline pairing.
