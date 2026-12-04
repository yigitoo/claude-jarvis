# Landing page anatomy

Reference for `copywriting`. The default order below works for most B2B and developer-tool pages. Every section has one job; if a section does not do its job for this page and this traffic, cut it. Visual layout, spacing and motion are decided with `ui-taste`; this file is about meaning and order.

## 1. Section order and jobs

| # | Section | Job | Required? |
|---|---|---|---|
| 1 | Hero | Say what it is, who it is for, why care; offer the primary action | Yes |
| 2 | Proof bar | Reduce "is this real?" anxiety immediately | If real proof exists |
| 3 | Problem | Make the visitor feel understood (push force) | Problem-aware traffic |
| 4 | How it works | Make the mechanism believable and the effort feel small | Usually |
| 5 | Value pillars | One block per messaging-house pillar, each with proof | Yes |
| 6 | Differentiation | Contrast with the alternative they are comparing against | Solution-aware traffic |
| 7 | Proof | Testimonials, case numbers, benchmarks, security | Yes |
| 8 | Objections / FAQ | Remove the reasons not to act (anxiety, habit) | Yes |
| 9 | Pricing teaser / offer | Answer "what does it cost?" before they leave to find out | If pricing is public |
| 10 | Final CTA | Restate the promise and the same primary action | Yes |
| 11 | Footer | Navigation, legal, contact, status, docs | Yes |

## 2. Section details

### Hero
Elements and keys:
- `home.hero.headline` - the value (from the messaging-house roof). Max ~60-70 chars so it fits 2-3 lines on mobile.
- `home.hero.subheadline` - mechanism + audience + category. Max ~160 chars.
- `home.hero.cta_primary` - verb + outcome.
- `home.hero.cta_secondary` - lower commitment (demo, docs).
- `home.hero.risk_reducer` - "No credit card required" (only if true).
- `home.hero.visual_alt` - alt text for the product visual.
- Optional `home.hero.trust_line` - "Used by 1,200 teams" (only if true and current).

Rules: show the real product (screenshot, short loop) rather than abstract illustration. The CTA is visible without scrolling on a 390x844 viewport.

### Proof bar
Logos (with permission), or one strong metric with source, or a well-known review rating with link. No proof yet? Skip the section; never fill it with "As seen on" lies or placeholder logos.

### Problem
2-4 short statements of the pain, from the voice-of-customer bank. Specific situations beat abstractions:
- Weak: "Release communication is hard."
- Strong: "Friday, 5 pm: you are turning 23 merged PRs into notes customers will skim, again."

### How it works
Three steps, each a verb + object + visual. If it takes more than three steps, it is either complex (show the first three) or not yet simple enough (product feedback).

### Value pillars
One block per pillar: claim (headline-sized), 1-2 sentences, proof (metric/quote/screenshot), optional link. Order by what the ICP cares about most, not by what was hardest to build.

### Differentiation
Options:
- "Unlike [alternative], [product] [difference]" sentence.
- Honest comparison table against the main alternative (including manual/status quo). Use only verifiable facts, dated; link sources for competitor claims; flag for legal review.
- "When to choose [competitor] instead" - credibility-building for technical audiences.

### Proof
Testimonials: quote with a specific outcome + name + role + company + photo (with permission). Case study numbers: before/after with timeframe. Security: certifications actually held (SOC 2 Type II report date, ISO 27001 certificate), data residency, link to security page.

### Objections / FAQ
5-8 questions max, from real objections. Answer in 1-3 sentences with a link for more. Typical set: pricing/billing, data and privacy, migration/import, integrations, what happens if I cancel (export), support, "who is behind this / is it maintained".

FAQ markup: valid schema, but do not promise FAQ rich results in Google (see `seo`).

### Pricing teaser
Plan names, starting price, the free tier or trial terms, link to full pricing.

### Final CTA
Repeat the roof promise in different words + the same primary CTA + risk reducer.

## 3. Worked deck excerpt

Product: ShipLog (changelog drafted from merged PRs). Traffic: Show HN + organic "changelog tool". Awareness: solution-aware. Primary CTA event: `signup_started`.

| Key | Text | Max | Notes | Status |
|---|---|---|---|---|
| `home.meta.title` | Changelog tool that drafts from merged PRs - ShipLog | 60 | Intent first, brand last | draft |
| `home.meta.description` | ShipLog turns merged pull requests into a customer-ready changelog, in-app widget and email digest. Review in Slack, publish in minutes. | 160 | | draft |
| `home.hero.headline` | Your changelog, written from your merged PRs | 70 | Roof | draft |
| `home.hero.subheadline` | ShipLog drafts customer-ready entries from pull requests and issues. You review in Slack; it publishes to your changelog page, app and inbox. | 160 | Mechanism + channels | draft |
| `home.hero.cta_primary` | Connect GitHub | 24 | Event `signup_started` | draft |
| `home.hero.cta_secondary` | See a sample changelog | 28 | Links to live demo page | draft |
| `home.hero.risk_reducer` | Free for one repo. No credit card. | 40 | True per pricing v1 | draft |
| `home.problem.item1` | You ship every week. Customers still ask if anything changed. | 80 | VoC #1 paraphrase | draft |
| `home.how.step1` | Connect GitHub and pick the repos customers care about | 70 | | draft |
| `home.how.step2` | Review drafted entries in Slack - edit, merge or skip | 70 | | draft |
| `home.how.step3` | Publish to your changelog page, in-app widget and email | 70 | | draft |
| `home.pillar1.title` | Minutes, not afternoons | 30 | | draft |
| `home.pillar1.body` | Pilot teams published their weekly changelog in a median of 6 minutes, down from about 2 hours. | 140 | Proof: pilot data 2026-10, n=3, self-reported baseline | draft |
| `home.faq.q1` | Will it publish something wrong to customers? | 60 | Anxiety | draft |
| `home.faq.a1` | Nothing publishes without a review. Drafts wait in Slack until someone approves them. | 160 | | draft |
| `home.final.headline` | Ship the changelog every time you ship | 60 | | draft |

Note the proof note on `home.pillar1.body`: a reviewer can trace the claim. If the pilot data did not exist, the pillar would be written without a number, or not at all.

## 4. Page variants

### Pricing page
- Plan names describe the customer ("Solo", "Team", "Business"), 2-4 tiers, recommended plan highlighted.
- Each plan: price, billing period, who it is for (one line), top limits, CTA.
- Comparison table grouped by job, limits explicit, no "contact us" for basic facts.
- FAQ: billing, cancellation, refunds, data export, security, taxes/currency.
- Events: `pricing_viewed`, `plan_selected`, `checkout_started`.
- Price changes are business decisions: user approval required.

### Comparison page ("X vs Y", "Y alternative")
- Honest, dated, sourced. State who should pick the competitor.
- Table of facts, then the situations where each is better.
- Keep current: review quarterly; stale comparison pages are a liability.

### Feature page
- One feature, one job: headline = the outcome, a real demo, 3 details, proof, CTA.

### Signup / onboarding
- Fewer fields; explain why each sensitive field is needed; social/passkey options; error messages per the microcopy patterns in SKILL.md.

## 5. Review checklist for a page

- [ ] Each section has a stated job; at least one section was considered and cut
- [ ] Hero passes the five-second test on a phone
- [ ] Proof is next to every claim, traceable in deck notes
- [ ] The main alternative is named or clearly implied
- [ ] Objections from the positioning anxiety/habit list are answered
- [ ] One primary CTA, repeated; no competing primary actions
- [ ] Every key has a max length and fits at 360 px
