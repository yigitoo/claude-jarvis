# Headline formulas

Reference for `copywriting`. Write at least 10 candidates across several formulas, score them, test the top two. Formulas are starting shapes, not fill-in-the-blank finished copy: every candidate must contain something specific to this product.

## 1. Formulas

| Formula | Shape | Good | Bad (why) |
|---|---|---|---|
| Outcome without pain | [Outcome] without [pain] | "Ship a changelog without writing one" | "Grow faster without the hassle" (no object) |
| Outcome + time | [Outcome] in [time] | "Deploy a Postgres replica in 90 seconds" (measured) | "Launch in seconds" (unmeasured, theater) |
| Category for ICP | [Category] for [ICP] | "The changelog tool for teams that ship weekly" | "The platform for modern teams" (no category, no ICP) |
| Mechanism | [Product does X] so [outcome] | "Your changelog, written from your merged PRs" | "AI that works for you" (no mechanism) |
| Contrast | [Old way] is [pain]. [New way]. | "Release notes take an afternoon. Yours can take six minutes." | "Say goodbye to old ways" (vague) |
| Problem question (problem-aware only) | Still [painful thing]? | "Still pasting Jira tickets into release notes?" | "Tired of inefficiency?" (no specific pain) |
| Specific number | [Number] [result] | "Cut CI time 38% by caching Docker layers" (source linked) | "10x your productivity" (unprovable) |
| Customer words | A VoC quote, near verbatim | "'Customers finally know what we shipped'" (permissioned) | Invented quote (fabrication) |
| Direct statement | [Product] is [category] that [difference] | "Plume is a Postgres GUI that never sends your data off your machine" | "Plume is the future of data" (theater) |
| Negative / reversal | Stop [doing X] | "Stop writing release notes by hand" | "Stop settling" (no object) |

Awareness fit:
- Unaware/problem-aware: problem question, outcome without pain, contrast.
- Solution-aware: category for ICP, mechanism, direct statement, contrast with the named alternative.
- Product-aware: specific number, customer words, offer.

## 2. Worked candidate list

Product: ShipLog. ICP: B2B SaaS teams shipping weekly. Awareness: solution-aware (Show HN, "changelog tool" search).

| # | Candidate | Formula |
|---|---|---|
| 1 | Your changelog, written from your merged PRs | Mechanism |
| 2 | Ship a changelog without writing one | Outcome without pain |
| 3 | The changelog tool for teams that ship weekly | Category for ICP |
| 4 | Stop writing release notes by hand | Reversal |
| 5 | Release notes take an afternoon. Yours can take six minutes. | Contrast + number |
| 6 | Still turning Jira tickets into release notes on Friday? | Problem question |
| 7 | Merged on Monday, announced on Monday | Outcome |
| 8 | Customers can't love what they never hear about | Clever |
| 9 | ShipLog drafts your changelog from pull requests; you approve in Slack | Direct statement |
| 10 | Every PR, explained to customers | Outcome |
| 11 | The changelog that writes itself | Cliche |
| 12 | Unlock the power of your release notes | Slop |

#11 and #12 fail the anti-slop pass; #8 is clever but fails the five-second test (what is it?).

## 3. Scoring rubric

Score each surviving candidate 0-2 per criterion. Keep the top 2-3 for testing.

| Criterion | 0 | 1 | 2 |
|---|---|---|---|
| Clarity: what is it? | Cannot tell | Category implied | Category/mechanism explicit |
| Relevance: is it for me? | Anyone | Implied ICP | ICP or their situation recognizable |
| Value: why care? | No outcome | Generic outcome | Specific outcome |
| Specificity | Could be any product | Some specifics | Only this product could say it |
| Truth | Unproven or inflated | True but unsupported on page | True and proof on page |
| Length | > 12 words | 9-12 words | <= 8 words (or fits 2 lines on mobile) |

| # | Clarity | Relevance | Value | Specificity | Truth | Length | Total |
|---|---|---|---|---|---|---|---|
| 1 | 2 | 1 | 1 | 2 | 2 | 2 | 10 |
| 2 | 1 | 1 | 2 | 1 | 2 | 2 | 9 |
| 3 | 2 | 2 | 0 | 1 | 2 | 2 | 9 |
| 5 | 1 | 1 | 2 | 2 | 2 (pilot data) | 1 | 9 |

Pick #1 for the hero; pair it with a subheadline that adds ICP and outcome; keep #5 as variant `.b`.

## 4. Pairing headline and subheadline

The subheadline answers what the headline left open:

| Headline gives | Subheadline adds |
|---|---|
| Mechanism (#1) | Outcome + where it publishes |
| Outcome (#2) | Mechanism + ICP |
| Category for ICP (#3) | The differentiator and the outcome |
| Contrast with a number (#5) | How + proof source |

Example:
- H: "Your changelog, written from your merged PRs"
- Sub: "ShipLog drafts customer-ready entries from pull requests and issues. You review in Slack; it publishes to your changelog page, app and inbox."

## 5. Five-second test protocol

1. Show the hero (headline, subheadline, CTA, visual) on a phone-sized screen for 5 seconds to someone in or near the ICP who has not seen it.
2. Hide it. Ask: "What is it?", "Who is it for?", "What would you do next?"
3. Pass: 4 of 5 people answer the first two correctly in their own words.
4. Record answers verbatim; their words are headline candidates for the next round.

Remote options: unmoderated tools (e.g. Lyssna, formerly UsabilityHub), or a quick screen-share. With no testers available, at minimum ask an uninvolved teammate and note the limitation.

## 6. Testing headlines live

- Treat as an experiment with the `growth-experiments` skill: one primary metric (usually signup start or activation, not clicks), guardrails, sample size calculated first.
- Low traffic (< a few thousand visitors per variant per month) cannot detect small headline effects; test radically different angles (mechanism vs contrast), or rely on five-second tests and interviews.
- Variant keys: `home.hero.headline.b`; never overwrite the control key during a test.

## 7. Quick anti-patterns

- Puns and wordplay that need context.
- Brand name as the headline ("Welcome to ShipLog").
- Questions for solution-aware visitors (they already know the pain).
- Stacked superlatives ("the fastest, simplest, most powerful").
- Promises the product does not keep on the first day of use.
