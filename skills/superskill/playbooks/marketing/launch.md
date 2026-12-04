# Launch

**Purpose:** get the right people to see, try and talk about what was built - on a planned day, through the channels where the ICP actually is, with the product, analytics and support ready for them.

**Owner:** Marketing, with the PM (who owns the go/no-go). **Phase:** planned at 4 Plan, executed at 7 Launch, measured at 8 Learn.
**Output:** `docs/superskill/marketing/launch-<slug>.md` (template: [`../../templates/launch-plan.md`](../../templates/launch-plan.md)).

## When to use

- New product, public beta, major feature, pricing change, relaunch.
- "Launch it", "announce it", "Product Hunt", "Show HN", "write the launch post".
- Every L-sized PRD. M-sized work gets a tier-3 launch (changelog + email) by default.

## The Iron Law

```
NO PUBLIC LAUNCH BEFORE GATE C (RELEASE READINESS) PASSES AND THE USER APPROVES THE GO.
```

Publishing is one of the four stop conditions: the PM never posts, emails or spends on the user's behalf without explicit approval (see SKILL.md rule 7). Agents draft; the user presses the button unless they said otherwise.

## Pick a tier

| Tier | When | Channels | Lead time |
|---|---|---|---|
| **1 - Major** | New product, relaunch, big category move | Everything below + launch platforms (Product Hunt, Show HN), press/creators, partners, launch event or video | 4-6 weeks |
| **2 - Notable** | Significant feature, new integration, new plan | Blog post, email to users, social posts, communities where relevant, in-app announcement | 1-2 weeks |
| **3 - Minor** | Improvements, fixes, small features | Changelog, release notes, in-app badge, maybe one social post | Same week |

Bias down. A tier-1 launch for a minor feature trains your audience to ignore you.

## Channels - how to use each well

**Your own channels first** (owned audience compounds): changelog, blog, email list, in-app announcement, docs. Release notes come from [`../pm/delivery.md`](../pm/delivery.md).

**Product Hunt** (tier 1)
- Launch days run on Pacific Time; a launch posted right after midnight PT gets the full day. Being featured is an editorial decision by Product Hunt, not guaranteed.
- Prepare: name, short tagline, description, gallery (real screenshots, a short demo video), maker comment explaining why you built it and what is free, an offer for the community if you have one.
- Ask your community to check it out and leave honest feedback. Do not ask for upvotes or use vote rings - it breaks Product Hunt's rules and gets launches penalized. Check the current guidelines on producthunt.com before launch day; they change.
- Be in the comments all day. Answer every question.

**Hacker News - Show HN** (tier 1, developer or technical products)
Per the official Show HN guidelines (news.ycombinator.com/showhn.html):
- It must be something people can try - run, use, or hold. Blog posts, sign-up pages, newsletters, landing pages and fundraisers do not qualify; post those as regular submissions.
- It should be easy to try without signing up or giving an email. Provide a demo, a free tier without signup, or the open-source repo.
- Title begins with "Show HN:". Plain and specific; no marketing superlatives.
- Do not ask friends to upvote or comment. Be around to answer questions.
- Routine version updates are not Show HN; a major overhaul can be.
- Write a first comment: what it is, why you built it, how it works technically, what is not done yet. Take criticism with curiosity.

**X / LinkedIn / Bluesky / Threads**
- One thread or post that shows the product working (short video or GIF > screenshots > text).
- Founder voice beats brand voice. Tell the story: the problem, the moment, what you built.
- Tag integration partners and people you actually worked with, not random influencers.

**Communities** (Reddit, Discord/Slack groups, forums, Indie Hackers, niche communities)
- Read each community's rules first; many ban self-promotion or require a specific day/thread.
- Contribute before you post. Lead with the problem and what you learned; disclose you built it.

**Email**
- Segment: existing users (what changed for them), waitlist (it's ready - here's your access), lapsed users (why to come back).
- One message, one CTA. Plain-text-looking emails often read as more personal; test.
- Only email people who opted in (see [`growth.md`](growth.md) on consent).

**Press, creators, partners** (tier 1)
- Short personalized pitch with the story and an embargoed preview. A press kit: logo, screenshots, founder bio, one-paragraph description, facts sheet.

## T-minus checklist

**T-4 weeks (tier 1) / T-2 weeks (tier 2)**
- [ ] Positioning approved; copy deck drafted ([`positioning.md`](positioning.md), [`copywriting.md`](copywriting.md))
- [ ] Launch tier, date and goals set (signups, activations - from [`../pm/metrics.md`](../pm/metrics.md))
- [ ] Channel list with owner per channel
- [ ] Assets list: demo video, screenshots, GIFs, OG images, press kit

**T-1 week**
- [ ] Landing page live (behind a flag if needed); SEO basics done ([`seo.md`](seo.md))
- [ ] Analytics events and UTM links tested end to end ([`growth.md`](growth.md))
- [ ] Onboarding works for a brand-new account on mobile and desktop
- [ ] Posts, emails and maker comments drafted and approved by the user
- [ ] Support ready: FAQ, docs, a way to report bugs, someone watching
- [ ] Load expectations shared with backend; rate limits and scaling checked ([`../backend/operations.md`](../backend/operations.md))

**T-1 day**
- [ ] Gate C passed (release readiness in [`../pm/delivery.md`](../pm/delivery.md))
- [ ] Go/no-go with the user
- [ ] Rollback plan known; feature flags ready
- [ ] Schedule: who posts what, when (in the platform's time zone)

**Launch day**
- [ ] Ship, then post owned channels, then external
- [ ] Watch errors, latency, signups funnel live dashboards
- [ ] Reply to every comment and question within the hour
- [ ] Log bugs as work orders; hotfix only through the normal review path

**T+1 to T+14**
- [ ] Thank-you notes to supporters and partners
- [ ] Follow-up email to new signups (activation nudge)
- [ ] Launch retro: goals vs actual, channel attribution, what to repeat ([`../../templates/retro.md`](../../templates/retro.md))

## Red flags

| Thought | Reality |
|---|---|
| "Let's launch everywhere on the same day" | Spread too thin, you answer nobody well. Pick 2-3 primary channels. |
| "Ask everyone to upvote" | Violates Product Hunt and Hacker News norms; it can sink the launch. |
| "Show HN our landing page" | Not allowed. It must be something people can try without signing up. |
| "Analytics can be added next week" | Then the launch teaches you nothing. Test events before T-1. |
| "Post it, then go to sleep" | Launch day is a conversation. Someone must be there. |
| "The agent can just publish the posts" | Publishing needs the user's explicit go (stop condition). |

## Links

- [`positioning.md`](positioning.md), [`copywriting.md`](copywriting.md), [`seo.md`](seo.md), [`growth.md`](growth.md)
- PM: [`../pm/delivery.md`](../pm/delivery.md) (Gate C, release notes), [`../pm/metrics.md`](../pm/metrics.md)
- Sources: Show HN guidelines - https://news.ycombinator.com/showhn.html ; HN guidelines - https://news.ycombinator.com/newsguidelines.html ; Product Hunt launch guide - https://www.producthunt.com/launch
