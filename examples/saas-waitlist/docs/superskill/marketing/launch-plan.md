---
title: Lineup v0.1 launch plan
date: 2026-11-10
status: ready
---

# Launch plan: Lineup v0.1.0

Guidance: `playbooks/marketing/launch.md`. Tier **2** (new product, small audience, no press). Launch day: **L = 2026-11-18 (Tuesday)**. All publishing is done by the user; the studio prepares everything below.

## Goals (from PRD-0001 section 9)

| Metric | Target | Source |
|---|---|---|
| Waitlists created in launch week | 25 (half of the 30-day goal) | `waitlist_created` |
| Signup -> confirmed across all waitlists | >= 60% | `signup_created`, `signup_confirmed` |
| Visitors from launch channels | 3,000 | UTM-tagged analytics |

## Channels

| Channel | Asset | Owner | When | Link (UTM) | Success signal |
|---|---|---|---|---|---|
| Product Hunt | Listing, 3 images, maker comment | User | L 00:01 PT | `?utm_source=producthunt&utm_medium=launch&utm_campaign=v0-1` | Top 10 of the day |
| Hacker News (Show HN) | "Show HN: Lineup - a waitlist that counts only confirmed people" + first comment explaining the intent idea | User | L 08:00 PT | `?utm_source=hn&utm_medium=launch&utm_campaign=v0-1` | Front page, 30+ comments |
| X | 5-post thread: problem -> idea -> demo GIF -> how referrals work -> link | User | L 09:00 PT | `?utm_source=x&utm_medium=social&utm_campaign=v0-1` | 20 waitlists from X |
| Indie maker communities (2) | Short post, no cross-posting spam | User | L+1 | `?utm_source=community&utm_medium=post&utm_campaign=v0-1` | 10 waitlists |
| Own waitlist (dogfood) | Launch email to Lineup's own confirmed list | User | L 07:00 PT | `?utm_source=lineup&utm_medium=email&utm_campaign=v0-1` | 40% open, 10% create a list |

## T-minus checklist

- [x] T-7: positioning and copy deck final (WO-0004)
- [x] T-5: hosted page live on staging; Core Web Vitals and axe checks green (WO-0005)
- [x] T-5: analytics events firing in staging; UTM parameters preserved through signup
- [x] T-3: Product Hunt listing drafted, images exported, maker comment written
- [x] T-3: Show HN title and first comment drafted; X thread drafted with demo GIF
- [x] T-2: sending domain verified (SPF, DKIM, DMARC); test emails land in inbox on 3 providers
- [ ] T-1: release v0.1.0 tagged and deployed (Gate C approved)
- [ ] T-0: post in channel order above; reply to every comment for the first 6 hours
- [ ] T+1: community posts; day-1 metrics snapshot in `.superskill/reports/`
- [ ] T+7: launch-week review against the goals table
- [ ] T+14: retro + 10 maker interviews on whether the intent signal helped

## Risks

| Risk | Mitigation |
|---|---|
| Confirmation emails in spam on launch day | Domain warm-up from T-5; monitor `email_bounced`; resend endpoint ready |
| Traffic spike | Rate limits in place; load test at 20 req/s passed; status message copy ready |
| "Another waitlist tool" reaction | Lead with the intent angle in every first comment; show stats screenshot |
