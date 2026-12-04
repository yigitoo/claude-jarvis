---
name: content-and-social
description: Use when the product needs an audience between launches - build-in-public posts, X/LinkedIn/Threads posts and threads, demo GIFs and short videos, a public changelog, newsletters, Reddit/Discord/forum participation, an editorial calendar - or when asked "how do people hear about this?", "write some posts", "give me 30 posts for the month", or when drafts read as generic AI filler. Gives cadence, per-platform formats, changelog-as-marketing, community etiquette, the repurposing pyramid, an anti-slop pass and measurement by signups, not likes.
---

# Content and Social

## Overview

The always-on engine: keep an audience growing between launches by **showing the work** - progress, decisions, numbers, mistakes, demos, changelogs - written by a person with something specific to say.

**Core principle:** specificity is the whole game. A post that any model could have written without seeing your product adds noise to the feed and subtracts trust from your name.

## When to Use

- From the first week of building (an audience takes months; start before you need it).
- After every release (the changelog is content).
- When the PM asks "how do people hear about this?" or the user asks for posts, threads, a newsletter, a calendar.
- Symptoms: drafts that open with "In today's fast-paced world"; 30 interchangeable posts generated in one go; the same link dropped in 20 subreddits; success measured by likes.

**Not for:** launch-day channel tactics (Product Hunt, Show HN, press) - `launch-planning`; page copy and voice rules - `copywriting`; message pillars - `positioning`; UTM and email rules - `growth-experiments`; search-led articles - `seo` (a calendar can include them).

## The Iron Law

```
EVERY POST CARRIES ONE SPECIFIC THING ONLY YOU COULD SAY.
```

A number, a screenshot, a decision, a mistake, a user's words (with permission). If a stranger's AI could have written it without seeing your product, do not post it.

**Stop condition:** posting on the user's accounts, emailing their list or commenting as them is an external action. Draft freely; publish only with the user's approval (per post, or a written standing policy).

## The Process

Create a todo per step.

### 1. Pick 1-2 home platforms
- [ ] Where does the ICP already read? (positioning doc: ICP context and VoC sources). Developer tools: X, Bluesky, HN, Reddit, dev.to, GitHub. B2B buyers: LinkedIn, newsletters. Consumer: short video platforms, Instagram, TikTok, YouTube.
- [ ] One channel posted weekly beats five channels posted once.

### 2. Set a cadence you can keep for 3 months

| Rhythm | What | Example |
|---|---|---|
| 2-4x / week | Short post: progress, decision, lesson, screenshot/GIF | "Cold start 2.1 s -> 0.6 s by lazy-loading the PDF lib. Flame graph below." |
| Weekly | Thread/long post: shipped, broke, next; metrics if shared | "Week 6: 41 -> 77 active teams. What moved it: ..." |
| Every release | Changelog entry + GIF + post | See "Changelog as marketing" |
| Monthly | Newsletter + retrospective | "November: revenue, churn, the feature we killed" |
| Quarterly | Deep piece: technical write-up, teardown, original data | "How we handle 10k webhooks/s on one Postgres" |

Share real numbers (revenue, users) only with the user's approval; never invent or round up.

### 3. Mine the work for material
- [ ] Keep `docs/superskill/marketing/content-log.md`: every work order, release, metric, bug, user conversation, decision is a candidate. The PM drops raw material in as it happens (date, what happened, the specific detail, asset link).
- [ ] Good material: a before/after number, a trade-off you made, a thing you were wrong about, a user quote, a surprising bug, a screenshot of something real.

### 4. Draft from the material, per platform
- [ ] Formats below; one idea per post.
- [ ] Publish natively (upload video/images to the platform; do not just paste links).

### 5. Run the anti-slop pass
Below. More than two hits -> rewrite from the specific thing.

### 6. Get approval, schedule, publish
- [ ] Calendar status: idea -> draft -> anti-slop pass -> approved -> scheduled -> published -> measured.

### 7. Engage
- [ ] Reply to every genuine comment in the first hours.
- [ ] Spend more time in others' threads than on your own posts.

### 8. Repurpose
- [ ] One core piece into many (pyramid below), each rewritten for its platform.

### 9. Measure monthly
- [ ] Optimize for signups/activations via UTM, and replies; drop formats that do neither.

## Post Formats by Platform

Check each platform's current length limits and link handling before relying on them; they change.

**X, Threads, Bluesky**
- Single post: hook line containing the specific thing -> 1-3 lines of detail -> visual (screenshot, GIF, short video). At most one relevant tag.
- Thread: post 1 makes a promise you keep ("How we cut onboarding from 9 steps to 3 - with the funnel numbers"); one idea per post; end with a summary and one CTA.
- Builder formats that work: before/after, "I was wrong about X", teardown of your own metric, 20-second demo, a decision with its trade-off, a tiny tutorial.

**LinkedIn**
- Story-first: situation -> tension -> what you did -> result -> lesson. Short paragraphs; the first two lines carry the hook (the rest is behind "see more").
- Native document (carousel) posts for step-by-step content; native video for demos.
- Tag people/companies only with permission and when genuinely involved.

**Short video and demo GIFs**
```
0-3 s    Hook: the problem in one line, or the end result shown first
3-20 s   Do the thing in the real product - real data, cursor visible, no fake UI
20-35 s  The payoff: result, time saved, the number
35-45 s  One CTA: "Try it at shiplog.dev" (spoken + on screen)
```
- Captions burned in (most people watch muted); 9:16 for short-video feeds, 16:9 or square for X/LinkedIn; the first frame must make sense as a still.
- README/changelog GIFs: under ~10 s, one action each, tightly cropped, readable text, clean loop. Record from a seeded demo account - never real customer data.

## Worked Example

Raw material (content log): "WO-0031 shipped template picker. Activation 24.1% -> 30.6% over 4 weeks (A/B, n=1,090). Interviews said blank setup took ~15 min."

<Bad>
```
In today's fast-paced world, onboarding is everything! [rocket emoji]

We're thrilled to unveil our revolutionary new onboarding experience that empowers
teams to unlock their full potential. It's not just a feature, it's a game-changer.

What do you think? Let us know in the comments! [pointing-down emoji]
#SaaS #Startup #Onboarding #Growth #ProductLed
```
No specific thing, banned words, rhetorical structure, hashtag soup, generic CTA.
</Bad>

<Good>
```
New users were spending ~15 minutes setting up a blank project before seeing anything useful.
Most gave up.

We tested starting them on a template with sample data instead.
4-week A/B test, ~1,100 signups: 7-day activation went from 24% to 31%.

The surprise: we thought people lacked motivation. It was setup effort.
Next we're testing when to ask for teammate invites.

[GIF: template picker -> report in 20 seconds]
```
One idea, real numbers (approved for sharing), a mistake, a visual, no hype.
</Good>

## Changelog as Marketing

- Public `/changelog` with dated entries: user benefit first, GIF/screenshot, who asked for it ("Requested by 14 teams"), docs link.
- Source: release notes (`../superskill/templates/release-notes.md`, `shipping-releases`). User language, not commit messages.
- Each entry becomes: a post, a newsletter line, an in-app "What's new", and a personal reply to everyone who requested it ("You asked, it shipped").
- Steady small entries signal momentum better than rare big ones.

## Community: Participate, Don't Spam

- **Reddit:** read each subreddit's rules and sidebar; many forbid or limit self-promotion or use dedicated threads/days. Build a real history of helpful comments before posting your project. Disclose you are the maker. Write for that sub's problem. Never use alt accounts or ask for upvotes (vote manipulation breaks Reddit's rules).
- **Discord/Slack communities:** introduce yourself, answer questions, share only in designated channels. Your own Discord is for users (support, feedback, early access) - staff it or do not open it.
- **HN, dev.to, Indie Hackers, forums:** contribute; post write-ups that teach something; Show HN rules in `launch-planning`.
- Be known for helping before you are known for posting. If a mod removes your post, read why; do not repost.

## Newsletter

- One clear promise ("Monthly: what we shipped, what we learned, one tactic you can steal") and a predictable schedule.
- Structure: 1 lead story -> 3-5 short items (changelog highlights, a metric, a user story) -> one CTA.
- Consented subscribers only; one-click unsubscribe; authenticated sending domain (SPF/DKIM/DMARC) - rules in `growth-experiments`.
- Personal sender name; reply-to goes to a human; replies are the best signal you will get.

## Repurposing Pyramid

```
                 1 core piece (deep write-up, talk, demo video, original data)
          3-5 mid pieces (blog sections, newsletter lead, LinkedIn long post, X thread)
   10-20 micro pieces (single posts, quote cards, GIF clips, short videos, community answers)
```

Create the core piece first, then cut down. Rewrite each derivative for its platform; link back to the core piece with a per-channel UTM.

## Editorial Calendar

Keep in `docs/superskill/marketing/calendar.md`:

```markdown
| Week | Date | Channel | Format | Pillar | Hook (specific) | Asset | Source (WO/release) | Owner | Status | Link | Result |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 49 | 2026-12-01 | X | Single + GIF | Speed | "Exports now finish in 4 s, not 40" | export.gif | WO-0031 | PM | scheduled | | |
| 49 | 2026-12-03 | LinkedIn | Story post | Trust | "The bug that deleted nothing - and why we still shipped a fix" | screenshot | postmortem-07 | Founder | draft | | |
| 50 | 2026-12-08 | Newsletter | Monthly | All | "November: 77 teams, one feature killed" | chart.png | metrics review | PM | idea | | |
```

## Anti-slop Pass

Shares its word list with `copywriting` and section 2 of `../ui-taste/references/anti-slop.md`; these are the social-specific additions.

**Banned openers:** "In today's fast-paced world", "In the ever-evolving landscape of", "Let's dive in", "Buckle up", "Here's the thing", "Picture this", "Ever wondered".

**Banned filler:** delve, navigate the complexities, harness the power, elevate, empower, game-changer, unleash, tapestry, realm, testament to, a myriad of, robust (unless about systems, with a number) - plus the `copywriting` banned words.

**Banned structures:** "It's not just X, it's Y"; rhetorical question + answer pairs; every list exactly three items; an exclamation mark on every sentence; emoji bullets on every line; hashtag soup; closing with "What do you think? Let me know in the comments!"; hedged nothing ("can help you potentially").

**Do instead:**
- Lead with the specific: number, name, screenshot, quote, date.
- One idea per post; short sentences; plain words; first person from a real person.
- Show the trade-off or the mistake - it is what makes it credible.
- Cut the first sentence (usually throat-clearing) and the last (usually a generic CTA) unless they carry information.
- Read it aloud: if you would not say it to a peer, rewrite.
- Use AI to edit your material, not to invent it. Disclose AI assistance where the platform or audience expects it. Never post AI-generated "user stories", testimonials or fake screenshots.

## Measurement

- Per post: impressions, engagement rate, link/profile clicks, **signups and activations via UTM**. Optimize for the last two plus replies; likes are a weak signal.
- Monthly review: top 5 posts by signups and by replies; format and pillar of each; repeat, change, drop. Write it in the calendar's Result column.
- Engine health: planned vs published (consistency), reply rate, newsletter subscribers and reply trends (opens are directional only), community mentions.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "Let's post on every platform" | You will post badly everywhere and stop in a month. One or two, consistently. |
| "We'll start marketing at launch" | An audience takes months. Start building in public now. |
| "Ask the model for 30 posts for the month" | You get 30 interchangeable posts. Start from the content log; use AI to edit. |
| "Drop the link in 20 subreddits" | That is spam; you will be banned and remembered. Participate first. |
| "Round the numbers up a bit" | Inflated claims destroy trust and can be illegal. Real numbers or none. |
| "Likes are up, it's working" | Check signups via UTM. Vanity metrics do not pay. |
| "Post now, ask the user later" | Posting on their accounts is an external action. Approval first. |
| "Nothing interesting happened this week" | Something broke, something was decided, someone said something. Check the content log. |

## Red Flags - STOP

- A draft with no number, name, screenshot, quote or decision in it.
- More than two anti-slop hits.
- A metric in a post that the user has not approved for sharing.
- A screenshot showing real customer data.
- The same text queued for several platforms unchanged.
- A community post from an account with no prior participation there.
- A post scheduled without an approval record.

## Quick Reference

| Item | Rule |
|---|---|
| Platforms | 1-2 where the ICP reads |
| Cadence | 2-4 short/week, weekly long, every release, monthly newsletter |
| Post | One specific thing, one idea, native visual |
| Video | 20-45 s, hook in 3 s, captions, real product |
| GIF | < 10 s, one action, demo account data |
| Community | Help first, disclose, one sub at a time |
| Measure | Signups/activations via UTM + replies |
| Publish | Only with approval |

## Definition of Done Checklist

- [ ] Home platforms chosen with reasoning from positioning
- [ ] Cadence written; content log running
- [ ] Calendar populated for the next 4 weeks from real material
- [ ] Every draft passed the anti-slop pass
- [ ] Approval recorded before publishing
- [ ] UTM per channel; monthly review written with signups per post

## Integration

- **Before:** `positioning` (pillars, ICP, VoC), `copywriting` (voice, banned words, proof rules).
- **With:** `shipping-releases` (release notes -> changelog), `growth-experiments` (UTMs, attribution, newsletter compliance), `seo` (long-form pieces in the calendar), `explaining-visually` (diagrams and demo visuals).
- **Around launches:** `launch-planning` (T1/T2 channel plans; post-launch roundup).
- **Shared assets:** `../superskill/templates/release-notes.md`, `../superskill/templates/copy-deck.md`, `../superskill/prompts/marketing-implementer.md`.
