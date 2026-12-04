---
title: Lineup - waitlists that tell you who will buy
date: 2026-11-02
status: approved
---

# Brief: Lineup - waitlists that tell you who will buy

## The ask (in the user's words)

> "I want to build a hosted waitlist for indie makers. People sign up, share a referral link, and move up the list."

## Why

Solo makers put up a "coming soon" page before launch, collect emails, and then launch to a list that mostly ignores them. Today's options (a form tool plus a spreadsheet, or a growth-hacking waitlist widget) count signups, not intent. The maker cannot tell 40 curious clicks from 40 likely buyers, so they cannot decide whether to build, pivot or price.

## Who

- **Primary:** solo makers and two-person teams, pre-launch, technical enough to paste an embed snippet, launching on Product Hunt / Hacker News / X.
- **Secondary:** their signups (they see a confirmation page and their position).
- **Not the target (v0.1):** startups with a growth team, agencies running many clients, e-commerce pre-orders.

## Desired outcome

Within 30 days of launch: 50 makers have an active waitlist, and their waitlists convert - at least 60% of signups confirm their email. Makers see an **intent signal** per signup (confirmed + referral depth) instead of a raw count.

## Premise challenge

"Waitlist builder" is a crowded, commoditized category. The sharper product inside the request is **"the waitlist that tells you who will actually buy"**: double opt-in plus referral depth as a simple intent score. Referral bumps stay, but as a signal first and a growth loop second. User accepted on 2026-11-02.

## Approaches considered

| Option | Summary | Pros | Cons |
|---|---|---|---|
| A (recommended) | Hosted waitlist page + embeddable form, JSON API behind both | Works for no-code and code makers; one product surface | Must ship a page and an API |
| B | API only, makers build their own form | Smallest build | Excludes most of the ICP; no shared page to market |
| C | No-code plugin (Framer / Webflow) | Distribution through marketplaces | Platform lock-in; review queues delay launch |

**Recommendation:** A - it serves the whole ICP and the hosted page is itself the marketing surface ("Powered by Lineup").

## Scope

- In: create a waitlist, public signup with double opt-in email, position and referral link, referral bumps, maker stats (count, confirmed rate, top referrers), hosted page + embeddable form.
- Out: custom domains, payments, team accounts, CSV export (cut at plan review, see PRD changelog), integrations.

## Size

**L** - new product, frontend + backend + marketing, launch.

## Constraints

- Solo maker budget: one region, managed Postgres, transactional email provider free tier.
- Stack: TypeScript end to end (user's preference); hosting on a managed platform.
- EU signups expected: store minimal PII (email only), clear consent text, deletion on request.

## Assumptions and open questions

- [x] Makers will accept double opt-in even though it lowers raw counts - validated in 5 maker conversations (4/5 yes).
- [x] Referral depth is a useful intent proxy - accepted as a v0.1 bet; measured in Learn.
- [ ] Pricing - free during v0.1; revisit after 50 active waitlists.

## Next step

Write PRD `docs/superskill/prd/waitlist-mvp.md` and positioning `docs/superskill/marketing/positioning.md`.
