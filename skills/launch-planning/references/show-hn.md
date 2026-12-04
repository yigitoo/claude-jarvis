# Show HN

Reference for `launch-planning`. Rules summarized from news.ycombinator.com/showhn.html (checked December 2026) and the HN guidelines (news.ycombinator.com/newsguidelines.html). Re-read both before posting; HN moderators enforce intent, not just the letter.

## 1. Eligibility

Show HN is for **something you've made that other people can play with**. HN users can try it out, give feedback and ask questions in the thread.

| Qualifies | Does not qualify (post as a regular submission, or not at all) |
|---|---|
| Software people can run or use now | Landing pages, sign-up pages, waitlists |
| Hardware (a video or detailed article is acceptable) | Newsletters |
| Books (a sample chapter is acceptable) | Blog posts and articles about something |
| A major overhaul of an existing project | Lists, collections, roundups |
| Open-source projects with a usable README/demo | Fundraisers |
| | Minor upgrades ("Foo 1.3.1 is out") |
| | Quickly generated one-offs, trivial projects |

Also required in spirit:
- **Non-trivial** and **worked on personally** by you; you are **around to discuss** it.
- **Easy to try**, ideally **without signups or emails**. If signup is unavoidable, provide a demo account, a playground, a video, or a no-login path.
- **Never ask friends to upvote or comment** (also forbidden by the general guidelines: no vote solicitation, no booster comments).

Decision check before posting:

```
Can a stranger try the core thing within 60 seconds of clicking, without giving an email?
  yes -> Show HN is appropriate
  no  -> add a demo/playground first, or submit the write-up as a regular post (no "Show HN")
```

## 2. Title

Format: `Show HN: <Name> - <what it does, plainly>`.

| Good | Bad (why) |
|---|---|
| Show HN: ShipLog - changelog drafted from your merged PRs | Show HN: ShipLog - The Future of Release Communication (hype, title case) |
| Show HN: A Postgres GUI that runs entirely offline | Show HN: I built something cool, check it out! (vague, exclamation) |
| Show HN: Tiny - a 2 KB alternative to date-fns for formatting | Show HN: Revolutionary AI-powered date library (superlatives) |

Rules of thumb: no superlatives, no exclamation marks, no clickbait; HN may edit titles that break guidelines. Lowercase after the dash reads naturally there.

## 3. Maker comment

Post immediately after submitting. HN readers want the how and why, honestly.

```
Hi HN, I'm [name]. [Product] [does what] for [who].

Why: [the concrete problem you had - a specific situation, not a market size].

How it works: [2-5 sentences of real technical detail: architecture, the hard part,
what you tried that didn't work, trade-offs you made].

What's rough: [known limitations, what's not built yet].

Try it: [link to the no-signup demo / install command]. [Pricing/open-source status in one line.]

I'd especially like feedback on [one specific question].
```

Example:

```
Hi HN, I'm Mara. ShipLog turns merged pull requests into a customer-facing changelog.

Why: at my last job we shipped weekly, but customers kept asking support whether we were
still working on things. Release notes took me 2 hours every Friday, so they stopped happening.

How it works: a GitHub app collects merged PRs and linked issues, groups them by labels and
paths you map to product areas, and drafts an entry per group with an LLM. Nothing publishes
without review - drafts go to a Slack thread where you edit or approve. The hard part was
grouping: PR titles are written for reviewers, not customers, so we use linked issue titles
first and fall back to the diff summary. It still gets refactors wrong sometimes, which is
why review is mandatory.

What's rough: GitLab support is not there yet; the email digest template is basic.

Try it: there's a sample changelog generated from the public Vite repo at shiplog.dev/demo
(no signup). Free for one repo.

I'd especially like feedback on the grouping - does the demo changelog read like something
your customers would understand?
```

## 4. Handling the thread

- Be there for at least the first 4-6 hours after posting; schedule the post for when you can.
- Answer technical questions precisely; say "I don't know" or "that's a fair criticism" when true.
- Do not argue, do not get defensive about naming, pricing or design choices; thank and explain once.
- Critical comments often contain the most useful feedback; log them as issues.
- Do not delete and repost if it gets little traction. Per HN FAQ, moderators may offer a second-chance pool for good posts; you can email hn@ycombinator.com rather than reposting repeatedly.
- No booster comments from colleagues; colleagues who comment must disclose affiliation.

## 5. Traffic and infrastructure

- HN front-page traffic arrives fast; make sure the demo is cached/static where possible and the signup path scales.
- Expect a skeptical, technical audience: page should load fast, work without JavaScript-heavy splash screens, and state pricing and data handling plainly.
- Tag the link (`?utm_source=hackernews&utm_medium=community&utm_campaign=<launch>`) only if it does not look spammy; many teams link clean and rely on referrer data instead. Decide in the launch plan.

## 6. After the thread

- Reply to late comments for a day or two.
- Collect feature requests and bugs into the backlog with links to the comments.
- Write down which explanations resonated; feed into positioning and copy.
- A regular (non-Show) post of a genuine technical write-up later is fine if it teaches something.
