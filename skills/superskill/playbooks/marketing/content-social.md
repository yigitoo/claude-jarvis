# Content and social (the always-on engine)

## Purpose / When to use

Keep an audience growing between launches by showing the work: build-in-public posts, demos, changelogs, community participation and a newsletter - written by a person with something specific to say, never generic AI filler. Use it from the first week of building (an audience takes months; start before you need it), after every release, and whenever the PM asks "how do people hear about this?".

Launch-day channel tactics (Product Hunt, Show HN, press) are in `playbooks/marketing/launch.md`; voice, proof and banned marketing words in `playbooks/marketing/copywriting.md`; message pillars in `playbooks/marketing/positioning.md`; UTM, analytics and lifecycle email in `playbooks/marketing/growth.md`; search-led content in `playbooks/marketing/seo.md`.

```
IRON LAW: EVERY POST CARRIES ONE SPECIFIC THING ONLY YOU COULD SAY -
a number, a screenshot, a decision, a mistake, a user's words.
If a stranger's AI could have written it without seeing your product, don't post it.
```

## Process

1. **Pick 1-2 home platforms** where your ICP already reads (positioning doc). Better one channel done weekly than five done once.
2. **Set the cadence** you can keep for 3 months (below). Consistency beats volume.
3. **Mine the work for material**: every work order, release, metric, bug and user conversation is a candidate post. The PM drops raw material into `docs/superskill/marketing/content-log.md` as it happens.
4. **Draft with the formats below**, run the anti-slop pass, publish natively (upload video and images to the platform, not just links).
5. **Engage**: reply to every genuine comment in the first hours; participate in others' threads more than you post your own.
6. **Repurpose** one core piece into many (pyramid).
7. **Measure monthly**; double down on formats that drive signups, drop the rest.

## Build in public: cadence

| Rhythm | What | Example |
|---|---|---|
| 2-4x / week | Short post: progress, a decision, a lesson, a screenshot/GIF | "Cut our cold start from 2.1 s to 0.6 s by lazy-loading the PDF lib. Flame graph below." |
| Weekly | Thread or long post: what shipped, what broke, what's next; metrics if you share them | "Week 6: 41 -> 77 active teams. What moved it: ..." |
| Every release | Changelog entry + demo GIF + post | See changelog-as-marketing |
| Monthly | Newsletter + retrospective (numbers, wins, misses, next bet) | "November: revenue, churn, the feature we killed" |
| Quarterly | Deep piece: technical write-up, teardown, original data | "How we handle 10k webhooks/s on one Postgres" |

Share real numbers only with the user's approval (revenue, users); never invent or round up.

## Post formats by platform

Check each platform's current length limits and link behavior before relying on them; they change.

**X (and Threads, similar norms)**
- Single post: hook line with the specific thing -> 1-3 lines of detail -> visual (screenshot, GIF, short video). No hashtag soup; at most one relevant tag.
- Thread: post 1 makes a promise you keep ("How we cut onboarding from 9 steps to 3 - with the funnel numbers"); one idea per post; end with a summary and one CTA.
- Formats that work for builders: before/after, "I was wrong about X", a teardown of your own metric, a 20-second demo, a decision with the trade-off, a tiny tutorial.

**LinkedIn**
- Story-first: situation -> tension -> what you did -> result -> lesson. Short paragraphs, line breaks, first two lines carry the hook (the rest is behind "see more").
- Native document/carousel posts work for step-by-step content; native video for demos.
- Tag people/companies only with permission and when they are genuinely involved.

**Short video and demo GIFs**
- Script for 20-45 seconds:
  ```
  0-3 s   Hook: the problem in one line or the end result shown first
  3-20 s  Do the thing in the real product - real data, cursor visible, no fake UI
  20-35 s The payoff: result, time saved, the number
  35-45 s One CTA: "Try it at acme.dev" (spoken + on screen)
  ```
- Captions burned in (most watch muted); 9:16 for short-video feeds, 16:9 or square for X/LinkedIn; first frame must make sense as a still.
- Demo GIFs for README/changelog: under ~10 s per GIF, one action each, cropped tight, readable text, loop cleanly. Record from a seeded demo account, never real customer data.

## Changelog as marketing

- Public changelog page (`/changelog`) with dated entries; each entry: what changed for the user (benefit first), a GIF/screenshot, who asked for it ("Requested by 14 teams"), link to docs.
- Source: release notes (`templates/release-notes.md`, `pm/delivery.md`). The changelog is user-facing language, not commit messages.
- Every entry becomes: a post, a line in the monthly newsletter, an in-app "What's new", and a reply to every user who requested it ("You asked, it shipped").
- Cadence signals momentum: steady small entries beat rare big ones.

## Community (participate, don't spam)

- **Reddit**: read each subreddit's rules and sidebar first; many forbid or limit self-promotion, some have dedicated threads/days. Have a real history of helpful comments before you ever post your own project. Disclose that you are the maker. Write for that sub's problem, not a copy-paste. Never use alt accounts or ask for upvotes (vote manipulation breaks Reddit's rules).
- **Discord / Slack communities**: introduce yourself, answer questions, share only in designated channels. Your own Discord is for users: support, feedback, early access - staff it or don't open it.
- **Hacker News, dev.to, Indie Hackers, forums**: contribute genuinely; post your write-ups when they teach something; see `launch.md` for Show HN rules.
- Rule of thumb: be known for helping before you are known for posting. If a mod removes your post, read why; don't repost.

## Newsletter

- One clear promise ("Monthly: what we shipped, what we learned, one tactic you can steal"); predictable schedule.
- Structure: 1 lead story (the most interesting thing this month) -> 3-5 short items (changelog highlights, a metric, a user story) -> one CTA.
- Consented subscribers only; easy unsubscribe; sending domain authenticated (SPF/DKIM/DMARC) - rules in `growth.md`.
- Plain, personal sender name; reply-to goes to a human; replies are the best signal you'll get.

## Repurposing pyramid

```
                 1 core piece (deep write-up, talk, demo video, original data)
          3-5 mid pieces (blog sections, newsletter lead, LinkedIn long post, X thread)
   10-20 micro pieces (single posts, quote cards, GIF clips, short videos, community answers)
```

Create the core piece first, then cut it down; each derivative is rewritten for its platform, not pasted. Link derivatives back to the core piece (UTM-tagged per channel).

## Editorial calendar (keep in `docs/superskill/marketing/calendar.md`)

```markdown
| Week | Date | Channel | Format | Pillar | Hook (specific) | Asset | Source (WO/release) | Owner | Status | Link | Result |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 49 | 2026-12-01 | X | Single + GIF | Speed | "Exports now finish in 4 s, not 40" | export.gif | WO-0031 | PM | scheduled | | |
| 49 | 2026-12-03 | LinkedIn | Story post | Trust | "The bug that deleted nothing - and why we still shipped a fix" | screenshot | postmortem-07 | Founder | draft | | |
| 50 | 2026-12-08 | Newsletter | Monthly | All | "November: 77 teams, one feature killed" | chart.png | metrics review | PM | idea | | |
```

Status flow: idea -> draft -> anti-slop pass -> approved -> scheduled -> published -> measured. Publishing on the user's accounts is an external action: the user approves posts (or a standing posting policy) before anything goes out.

## Anti-slop copy rules

Run every draft through this pass. If more than two hits, rewrite from the specific thing, not by swapping synonyms.

**Banned phrasing** (generic AI tells) - in addition to `copywriting.md`'s banned words:
- Openers: "In today's fast-paced world", "In the ever-evolving landscape of", "Let's dive in", "Buckle up", "Here's the thing", "Picture this", "Ever wondered".
- Filler verbs/nouns: "delve", "navigate the complexities", "harness the power", "elevate", "empower", "game-changer", "unleash", "tapestry", "realm", "testament to", "a myriad of", "robust" (unless about systems, with a number).
- Structures: "It's not just X, it's Y"; rhetorical question + answer pairs; every list exactly three items; every sentence ending with an exclamation mark; emoji bullets on every line; closing with "What do you think? Let me know in the comments!".
- Hedged nothing: "can help you potentially", "may significantly improve".

**Do instead**
- Lead with the specific: number, name, screenshot, quote, date.
- One idea per post; short sentences; plain words; first person from a real person.
- Show the trade-off or the mistake - it's what makes it credible.
- Cut the first sentence (it's usually throat-clearing) and the last (usually a generic CTA) - keep them only if they carry information.
- Read it aloud: if you wouldn't say it to a peer, rewrite.
- Disclose AI assistance where the platform or your audience expects it; never post AI-generated "user stories", testimonials or fake screenshots.

## Measurement

- Track per post: impressions, engagement rate, profile/link clicks, **signups/activations attributed via UTM** (`growth.md`). Optimize for the last two; likes are a weak signal.
- Monthly review: top 5 posts by signups, by replies; format and pillar of each; what to repeat, what to drop. Write it in the calendar's Result column.
- Leading indicators for the engine: posting consistency (planned vs published), reply rate, newsletter subscribers and open/reply trends (opens are directional - privacy features distort them), community mentions.

## Red flags

| Thought | Reality |
|---|---|
| "Let's post on every platform" | You'll post badly everywhere and stop in a month. One or two, consistently. |
| "We'll start marketing at launch" | An audience takes months. Start building in public now. |
| "Ask the model for 30 posts for the month" | You'll get 30 interchangeable posts. Start from your specific material; use AI to edit, not to invent. |
| "Drop the link in 20 subreddits" | That's spam; you'll be banned and remembered. Participate first, one community at a time. |
| "Round the numbers up a bit" | Fabricated or inflated claims destroy trust and can be illegal. Real numbers or none. |
| "Likes are up, it's working" | Check signups via UTM. Vanity metrics don't pay. |
| "Post it now, I'll ask the user later" | Posting on their accounts is an external action. Get approval. |

## Outputs

- `docs/superskill/marketing/content-log.md` (raw material), `calendar.md` (plan + results), changelog entries, demo GIF/video scripts, newsletter issues, monthly content review

## Related

- `playbooks/marketing/positioning.md`, `playbooks/marketing/copywriting.md`, `playbooks/marketing/launch.md`, `playbooks/marketing/growth.md`, `playbooks/marketing/seo.md`
- `playbooks/pm/delivery.md` (release notes), `playbooks/pm/metrics.md`, `templates/release-notes.md`, `templates/copy-deck.md`
