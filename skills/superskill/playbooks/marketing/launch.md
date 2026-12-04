# Launch

## Purpose / When to use

Plan and run a launch so the right people hear about the product, can try it immediately, and the team learns from the response. A launch is a **release + a story + channels + a measurement plan**, executed on a dated checklist.

Use at phase 7 (Launch) after Gate C (release readiness, `playbooks/pm/delivery.md`), and whenever the user says "launch", "announce", "Product Hunt", "Show HN", "go live", "press".

```
IRON LAW: DO NOT ANNOUNCE WHAT PEOPLE CANNOT USE.
Gate C passed, production verified, signup/try path works for a stranger,
analytics firing - before any public post. A launch spike on a broken funnel is wasted forever.
```

Publishing posts, emailing lists, and spending money are **stop conditions** (SKILL.md rule 7): prepare everything, then get explicit user approval to publish.

## 1. Pick the launch tier

| Tier | When | Channels | Prep time |
|---|---|---|---|
| **T1 - Major** | New product, v1.0, pricing model change, big rebrand | All owned + PH + HN + social + communities + press + email | 3-6 weeks |
| **T2 - Notable** | Significant feature, new integration, new segment | Blog/changelog, email to relevant segment, social, 1-2 communities | 1-2 weeks |
| **T3 - Minor** | Improvements, fixes, small features | Changelog, in-app note, maybe a social post | Same day |

You get one "first launch" per channel audience; spend T1 only on things worth it. Several launches over time (PH again for a major new version, etc.) are fine when each is substantive.

## 2. Build the story

From `docs/superskill/marketing/positioning.md`:
- **One-liner** (roof of the messaging house).
- **Why now / why us** - the trigger, the origin story, what was hard.
- **What's new** - concrete, demonstrable.
- **Who it's for** - ICP, and who it is not for.
- **Proof** - numbers, early users, benchmarks.
- **The ask** - try it, give feedback, star, subscribe.

Assets: 30-90 s demo video or GIF (no music required, captions on), 3-5 screenshots of the real product, logo/OG image (1200x630 is the common OG size), short + long descriptions, FAQ, founder/maker first comment, press kit page.

## 3. Channels

### Product Hunt
- Needs a maker account in good standing; prepare the listing (name, tagline, description, gallery, first comment, topics) in advance and schedule.
- The PH day runs on Pacific Time; most teams launch at the start of the PT day to get the full 24 hours. Verify current launch rules and timing at producthunt.com before scheduling.
- Do not buy or solicit upvotes; ask your audience to **check it out and leave feedback**. Vote rings get penalized.
- Be in the comments all day; answer every question.
- Offer something for PH users only if real (extended trial, discount).

### Hacker News (Show HN)
Rules verified at news.ycombinator.com/showhn.html (Dec 2026):
- Show HN is for **something you made that people can try** (run on their computer or hold in their hands; hardware may use a video or detailed article, books a sample chapter).
- **Off topic**: blog posts, sign-up pages, newsletters, lists, landing pages, fundraisers - post those as regular submissions, not Show HN.
- The project should be **non-trivial** and something you **worked on personally and are around to discuss**. No quickly-generated one-offs.
- Make it easy to try, **ideally without signups or emails**.
- Minor upgrades ("Foo 1.3.1 is out") generally do not qualify; a major overhaul may.
- Title begins with "Show HN"; posts appear on /shownew, then /show after a small points threshold.
- **Never ask friends to upvote or comment.**
Practice: plain factual title ("Show HN: X - one-line what it does"), a maker comment explaining how and why it was built and what feedback you want, no marketing superlatives, answer technical questions humbly and fast, accept criticism without arguing.

### X / LinkedIn
- Thread or post with the demo video natively uploaded, the one-liner, 2-3 specifics, link in the post (or first reply if reach data says so - test it).
- Founders/team post from personal accounts; company account amplifies.
- LinkedIn: story-first (why we built it), fewer hashtags, tag partners/customers only with permission.
- Pre-brief friendly accounts with the link and assets; ask for honest reshares, not scripted ones.

### Communities (Reddit, Discord, Slack groups, forums, dev.to, Indie Hackers)
- Read each community's rules; many ban self-promotion or require specific days/flairs.
- Be a participant first; post as a maker sharing work and asking for feedback; tailor the post to that community's problem.
- One community at a time; no copy-paste blasts.

### Email
- Own list: launch announcement to subscribers/waitlist (consented contacts only; include unsubscribe; follow CAN-SPAM/GDPR/local law).
- Segment: waitlist (invite + offer), existing users (what's new for them), partners (assets to share).
- Plain, personal tone; one CTA; UTM-tagged links (`playbooks/marketing/growth.md`).

### Press and creators
- Only for T1 with a real story. Build a short list of journalists/newsletters/creators who covered this space; personalized pitch (3-5 sentences + link + assets), offer embargoed access a few days ahead; respect embargo terms.
- Have a press kit page: one-liner, boilerplate, founder bios, screenshots, logo, contact.

### Owned
- Blog post / changelog entry, docs updated, in-app announcement, release notes (`templates/release-notes.md`), website banner.

## 4. T-minus checklist (T1; compress for T2)

**T-21 to T-14**
- [ ] Positioning approved; launch tier and date chosen (avoid major holidays and big competing events)
- [ ] Launch plan from `templates/launch-plan.md`; owners assigned
- [ ] Success metrics and targets defined; events + UTMs specified (`growth.md`)
- [ ] Copy deck for launch page and posts drafted (`copywriting.md`)

**T-14 to T-7**
- [ ] Demo video, screenshots, OG image, press kit produced
- [ ] PH listing drafted; HN post + maker comment drafted; social posts drafted
- [ ] Press/creator pitches sent (embargo date stated)
- [ ] Waitlist/email sequence written and tested (render, links, unsubscribe)
- [ ] SEO basics on launch page (title, description, OG, canonical, sitemap) (`seo.md`)

**T-7 to T-1**
- [ ] Gate C passed; production smoke test as a new user on mobile + desktop
- [ ] Load expectations: rate limits, autoscaling, caching, status page ready (`playbooks/backend/operations.md`)
- [ ] Analytics verified end-to-end (event appears in tool with UTMs)
- [ ] Support: FAQ, canned replies, who is on comments/support per time block
- [ ] Rollback/feature-flag plan for launch-day bugs
- [ ] User approval recorded to publish (stop condition)

## 5. Day-of runbook

- [ ] Final prod check (signup, core action, payment if any) - 30 min before
- [ ] Publish in planned order (e.g. PH at PT day start -> blog/changelog -> email -> social -> HN when team is awake to answer -> communities)
- [ ] Every channel link carries its UTM
- [ ] Respond to every comment within the planned SLA; log bugs and feature requests
- [ ] Hourly check: errors, latency, signups, activation; fix-forward or flag-off per plan
- [ ] No vote solicitation anywhere; thank people for feedback, not votes
- [ ] End of day: snapshot metrics and notable feedback in the launch plan

## 6. Post-launch

- **Day 1-3**: reply to stragglers, follow up with users who hit problems, thank supporters, publish fixes for launch bugs.
- **Week 1**: report: traffic by channel (UTM), signups, activation rate, retention cohort start, top feedback themes, bugs; compare to targets.
- **Week 2-4**: case studies with early users, roundup post ("what we learned"), nurture email sequence, update positioning/copy with what resonated (customer words from comments).
- Retro (`templates/retro.md`): what worked per channel, what to repeat, what to drop. Feed metrics into `playbooks/pm/metrics.md`.

## Red flags

| Thought | Reality |
|---|---|
| "Launch now, fix the signup bug after" | Iron Law. You cannot relaunch to the same audience. |
| "Ask the team and friends to upvote" | Against PH and HN rules; detected and penalized. Ask for feedback. |
| "Show HN our landing page / waitlist" | Off topic per HN rules. Show HN needs something people can try now. |
| "Post the same text everywhere" | Each channel has its own norms. Tailor or skip. |
| "We'll add analytics after launch" | The launch spike is your biggest data set. Instrument first. |
| "Press will find us" | They won't. Pitch with a story, or skip press. |
| "Launch is the finish line" | It is the start of the feedback loop. Plan week 1-4. |

## Outputs

- `docs/superskill/marketing/launch-<slug>.md` from `templates/launch-plan.md` (tier, story, channels, owners, T-minus, day-of, metrics).
- Drafted posts and assets referenced from the plan; release notes (`templates/release-notes.md`).
- Post-launch report and retro (`templates/retro.md`).

## Related

- `playbooks/marketing/positioning.md`, `playbooks/marketing/copywriting.md`, `playbooks/marketing/seo.md`, `playbooks/marketing/growth.md`
- `playbooks/pm/delivery.md` - Gate C, release flow
- `playbooks/backend/operations.md` - capacity, monitoring, rollback
- `templates/launch-plan.md`, `templates/release-notes.md`, `templates/retro.md`
