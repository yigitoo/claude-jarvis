---
title: Landing
slug: landing
version: 0.2.0
status: draft
positioning: docs/superskill/marketing/positioning.md
created: 2026-11-10
---

# Copy deck: Landing

<!-- Keys are stable: <page>.<section>.<element>. Finalised by WO-0005 (version 1.0.0). -->

## home

| Key | Copy | Limit | Notes / source |
|---|---|---|---|
| `home.meta.title` | Shiftly - shift swaps for small cafes | 60 chars | SEO title |
| `home.meta.description` | Staff swap shifts among themselves, only trained people can cover, and your rota stays right. Private beta. | 160 chars | |
| `home.hero.headline` | Shift swaps that sort themselves out | 60 chars | messaging roof |
| `home.hero.subheadline` | Your staff offer and claim shifts. Only people trained for the role can take them. You approve with one tap. | 140 chars | pillars 1-2 |
| `home.hero.cta_primary` | Request beta access | 24 chars | verb + outcome |
| `home.hero.cta_secondary` | See how it works | 24 chars | anchors to how |
| `home.proof.items` | SLOT - add quotes from beta cafes with written permission | | none exist yet; do not fill |
| `home.problem.body` | "I get the swap texts at 6 am, then I check who's trained on the machine." Sound familiar? | | owner intake quote, used with permission |
| `home.how.step1.title` | Import your rota | | |
| `home.how.step1.body` | Upload the CSV you already have. No rota rebuilding. | | |
| `home.features.f1.title` | Only the right people cover | | pillar 2 |
| `home.features.f1.body` | Shifts are tagged by role, so a new hire can't grab the opening barista shift. | | PRD US-2 |
| `home.faq.q1.question` | Do my staff need to install an app? | | objection 1 |
| `home.faq.q1.answer` | No. They get a link by email or push and swap from any phone. | | |
| `home.cta_final.headline` | Get your mornings back | | |

## app (microcopy)

| Key | Copy | Notes |
|---|---|---|
| `app.empty.open_shifts.title` | No open shifts - nice. | says what to do next: nothing |
| `app.error.already_claimed.message` | Someone just claimed this shift. Pull to refresh for others. | 409 already-claimed |
| `app.error.too_late.message` | This shift starts in under 2 hours. Please call your manager. | 422 too-late |
| `app.error.role_mismatch.message` | This shift needs a role you don't have yet. | 403 role-mismatch |

## proof.todo

Proof to collect before launch (quotes, case studies, numbers with source):
- Two written quotes from beta owners after two weeks of use.
- Median time-to-approved-swap from beta data, with the date range.

## Changelog

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-11-10 | First draft |
| 0.2.0 | 2026-11-12 | App error keys added for WO-0003 |
