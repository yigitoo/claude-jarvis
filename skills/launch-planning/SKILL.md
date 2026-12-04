---
name: launch-planning
description: Use when the user says "launch", "announce", "go live", "Product Hunt", "Show HN", "press", "waitlist email" or "release announcement"; when a release is ready and nobody has planned who will hear about it; when picking a launch date or channels; or when tempted to post before the signup path and analytics are verified. Gives launch tiers, the story and asset list, channel rules (Product Hunt and Show HN verified against their official guidance), a dated T-minus checklist, a day-of runbook and the post-launch loop.
---

# Launch Planning

## Overview

A launch is **a release + a story + channels + a measurement plan**, executed on a dated checklist. The goal is that the right people hear about the product, can try it immediately, and the team learns from the response.

**Core principle:** you get one first impression per audience. Spend it only when the product works for a stranger and you can measure what happens.

## When to Use

- After release readiness (Gate C) for anything users should hear about.
- Planning a Product Hunt launch, a Show HN, a press push, a waitlist invite, or a feature announcement.
- Choosing a date, tier or channel mix.
- Symptoms: "let's post it tonight"; "ask everyone to upvote"; "Show HN our waitlist"; launch date set but analytics not wired; same text pasted to five channels.

**Not for:** the release mechanics themselves (versioning, rollout, rollback) - `shipping-releases`; the always-on posting engine between launches - `content-and-social`; writing the page copy - `copywriting`.

## The Iron Law

```
DO NOT ANNOUNCE WHAT PEOPLE CANNOT USE.
```

Before any public post: Gate C passed, production verified, the signup/try path works for a stranger on mobile and desktop, analytics events fire with UTMs. A launch spike on a broken funnel is wasted forever - you cannot relaunch to the same audience.

**Stop condition:** publishing posts, emailing lists and spending money are external actions. Prepare everything; get explicit user approval before anything goes out (see the stop conditions in `superskill`).

## The Process

Create a todo per step. Plan file: `docs/superskill/marketing/launch-<slug>.md` from `../superskill/templates/launch-plan.md`.

### 1. Pick the tier

| Tier | When | Channels | Prep |
|---|---|---|---|
| T1 Major | New product, v1.0, pricing model change, rebrand | Owned + PH + HN + social + communities + press + email | 3-6 weeks |
| T2 Notable | Significant feature, integration, new segment | Changelog/blog, segment email, social, 1-2 communities | 1-2 weeks |
| T3 Minor | Improvements, fixes, small features | Changelog, in-app note, maybe one post | Same day |

Spend T1 only on what earns it. Product Hunt allows a relaunch after two months (sooner only via a relaunch request) when there is a substantial update - see `references/product-hunt.md`.

### 2. Set goals and measurement
- [ ] Primary goal (signups, activated users, paid conversions, qualified feedback) with a target number.
- [ ] Events and UTM vocabulary from `growth-experiments`; one UTM-tagged link per channel and placement.
- [ ] Baseline captured (current daily signups, activation rate) so the spike can be read.

### 3. Build the story (from `positioning`)
- **One-liner** (messaging-house roof).
- **Why now / why us** - trigger, origin, what was hard.
- **What's new** - concrete, demonstrable.
- **Who it's for** - and who it is not for.
- **Proof** - numbers, early users, benchmarks (real, permissioned).
- **The ask** - try it, give feedback, subscribe. Never "upvote".

### 4. Produce assets
- [ ] 30-90 s demo video/GIF of the real product, captions on.
- [ ] 3-5 real screenshots; OG image 1200x630; logo.
- [ ] Short (60 chars) and long descriptions; FAQ; maker first comment.
- [ ] Launch page or changelog entry with SEO basics (`seo`).
- [ ] Press kit page for T1.
- [ ] All copy in the copy deck (`copywriting`), anti-slop pass done.

### 5. Choose and prepare channels
Per channel, tailor the post to its norms (summary below; full rules in references). Skip channels you cannot staff on the day.

### 6. Run the T-minus checklist
`references/t-minus-checklist.md` - dated from T-21 to T+28 with owners.

### 7. Execute the day-of runbook
Publish in the planned order; staff comments; watch errors and the funnel hourly; fix-forward or flag-off per plan.

### 8. Close the loop
Week-1 report vs targets, retro (`../superskill/templates/retro.md`), positioning/copy updates from what resonated, metrics into `product-metrics`.

## Channel Rules (summary)

### Product Hunt (verified against help.producthunt.com launch guide, Dec 2026)
- Launches go live at **12:01 AM Pacific Time** on the scheduled date and run to midnight PT. Schedule from tomorrow up to **30 days ahead**.
- **Never ask for upvotes**; anything that requires or rewards upvotes can get the launch removed. One real person per account; no extra accounts.
- Ranking uses upvotes, comments, time since launch and other signals; upvotes from established members weigh more. Featuring on the homepage is an editorial decision.
- You can and should hunt your own product; a famous hunter gives no advantage. Linking straight to the product is fine.
- Be in the comments all day (split shifts across time zones).
Details: `references/product-hunt.md`.

### Show HN (verified against news.ycombinator.com/showhn.html, Dec 2026)
- For **something you made that people can try** now. Not for landing pages, sign-up pages, newsletters, blog posts, lists or fundraisers.
- Non-trivial, made by you, and you are around to discuss it. Easy to try, ideally without signup.
- Minor version bumps do not qualify; a major overhaul may.
- **Never ask friends to upvote or comment.**
Details, title and maker-comment examples: `references/show-hn.md`.

### X / LinkedIn
- Native video upload of the demo, the one-liner, 2-3 specifics, the link (test link-in-post vs first reply on your own account).
- Founders post from personal accounts; company account amplifies. LinkedIn: story-first, few hashtags, tag partners only with permission.
- Pre-brief friendly accounts with link and assets; ask for honest reshares, not scripted ones.

### Communities (Reddit, Discord, Slack groups, forums, dev.to, Indie Hackers)
- Read each community's rules; many restrict self-promotion to specific threads/days.
- Participate before you post; disclose you are the maker; tailor to that community's problem; one community at a time.

### Email
- Consented contacts only; unsubscribe link; physical address where required (CAN-SPAM); GDPR/ePrivacy and local law.
- Segments: waitlist (invite + offer), existing users (what is new for them), partners (assets).
- Plain, personal tone; one CTA; UTM-tagged links.

### Press and creators (T1 with a real story only)
- Short list of journalists/newsletters/creators who covered the space. 3-5 sentence personalized pitch + link + assets; offer embargoed access a few days ahead; respect embargoes.

### Owned
- Changelog entry, blog post, docs updated, in-app announcement, release notes (`../superskill/templates/release-notes.md`), site banner.

## Sequencing Example (T1, team in Europe)

| Time (CET) | Action | Owner |
|---|---|---|
| 08:30 | Final prod check: signup, core action, payment | Eng |
| 09:01 (00:01 PT) | Product Hunt goes live (scheduled); maker comment posted | Founder |
| 09:15 | Changelog + blog published; site banner on | PM |
| 10:00 | Email to waitlist (segment A), existing users (segment B) | PM |
| 15:00 | X + LinkedIn posts (US morning) | Founders |
| 16:00 | Show HN (only if there is something to try without signup; team awake 8+ hours to answer) | Founder |
| Hourly | Errors, latency, signups, activation; comment SLA check | Eng + PM |
| 08:59 next day | PH day ends; snapshot metrics into plan | PM |

Show HN and Product Hunt on the same day split attention; many teams separate them by days. Decide by staffing, not superstition.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "Launch now, fix the signup bug after" | Iron Law. You cannot relaunch to the same audience. |
| "Ask the team and friends to upvote" | Against PH and HN rules; detected and penalized. Ask for feedback. |
| "Show HN our landing page / waitlist" | Off topic per HN rules. Show HN needs something people can try now. |
| "Same text everywhere saves time" | Each channel has norms. Tailor or skip the channel. |
| "We'll add analytics after launch" | The launch spike is your biggest data set. Instrument first. |
| "Press will find us" | They won't. Pitch with a story, or skip press. |
| "Launch is the finish line" | It starts the feedback loop. Plan weeks 1-4. |
| "We need a famous hunter on PH" | PH says hunter identity does not affect ranking. Hunt it yourself. |

## Red Flags - STOP

- No recorded user approval to publish.
- Signup path not tested by someone outside the team in the last 24 hours.
- Any message that contains "upvote", "vote for us" or a vote-for-reward giveaway.
- A Show HN link that leads to a waitlist or requires signup to see anything.
- Links without UTMs.
- Nobody assigned to comments for part of the launch window.
- Launch date on a major holiday in the core market or the same day as a big event in your space.

## Quick Reference

| Item | Rule |
|---|---|
| PH start | 12:01 AM PT, runs to midnight PT; schedule up to 30 days ahead |
| PH relaunch | > 2 months since last launch, or a relaunch request; substantial change |
| PH asks | Feedback and sharing; never upvotes |
| Show HN | Try-able now, made by you, no signup ideally, no vote requests |
| OG image | 1200x630 |
| Demo video | 30-90 s, captions, real product |
| Email | Consent, unsubscribe, one CTA, UTMs |
| Report | Week 1: traffic by channel, signups, activation, feedback themes |

## Definition of Done Checklist

- [ ] Tier, date, goals and targets in the launch plan
- [ ] Story and assets ready; copy in the deck; anti-slop pass
- [ ] Channel posts drafted per channel norms
- [ ] T-minus checklist complete; Gate C passed; analytics verified end to end
- [ ] User approval to publish recorded
- [ ] Day-of runbook executed; metrics snapshot at end of day
- [ ] Week-1 report and retro written; learnings fed into positioning and copy

## Integration

- **Before:** `positioning` (story), `copywriting` (launch page, posts, listings), `seo` (launch page basics), `growth-experiments` (events, UTMs), `shipping-releases` (Gate C, release notes), `operations-sre` (capacity, status page, rollback).
- **After:** `product-metrics` (results vs targets), `content-and-social` (keep the audience warm), `growth-experiments` (fix the biggest funnel leak the launch revealed).
- **Phones:** `mobile-and-pwa` for store listings and review timelines.
- **Shared assets:** `../superskill/templates/launch-plan.md`, `../superskill/templates/release-notes.md`, `../superskill/templates/retro.md`, `../superskill/templates/copy-deck.md`.

## References

- `references/product-hunt.md` - listing anatomy, timing, rules, comment playbook, relaunch rules.
- `references/show-hn.md` - eligibility, titles, maker comment template, how to handle the thread.
- `references/t-minus-checklist.md` - the full dated checklist from T-21 to T+28, with T2/T3 compressions.
