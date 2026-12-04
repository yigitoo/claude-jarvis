---
name: growth-experiments
description: Use when asked "how do we get more users / convert / retain", when a metric stalls, before a launch (instrumentation), when defining analytics events or UTM links, when designing onboarding, lifecycle email, a pricing page or a referral program, or when someone wants to A/B test something, declare a test winner, or "track everything and decide later". Gives the AARRR funnel method, aha-moment and activation definitions, an event taxonomy and tracking plan, UTM rules, experiment design with sample-size math, and lifecycle, pricing and referral rules.
---

# Growth Experiments

## Overview

Grow by **measuring the funnel, finding the biggest leak, and running disciplined experiments** - not by piling on tactics. Marketing owns acquisition and messaging, engineering implements events and experiments, the PM owns the metrics plan.

**Core principle:** a change you cannot measure is an opinion, and a test you stopped when it looked good is a coin flip you rigged. Instrument first, decide the sample size before launch, and accept "inconclusive" as a result.

## When to Use

- Defining analytics for a new product or feature; writing a tracking plan.
- Before any launch (events + UTMs are launch prerequisites).
- A metric stalls or drops; onboarding feels slow; trial conversion is low.
- Designing lifecycle email, pricing page, referral program.
- Anyone proposing, monitoring, or calling an A/B test.
- Symptoms: event names like `click`, `Button Clicked`, `signupSuccess2`; UTMs typed by hand; "the test is up 12% after two days"; "activation = signed up"; buying ads while week-1 retention is 8%.

**Not for:** choosing the North Star and setting company-level targets (`product-metrics`); deep statistical analysis of existing data (`data-analysis`); deciding what to build next overall (`prioritizing-work`).

## The Iron Law

```
NO GROWTH WORK WITHOUT A MEASURED BASELINE.
```

Instrument the funnel and record the current numbers before changing anything. And its corollary for experiments:

```
SAMPLE SIZE AND DECISION RULE ARE FIXED BEFORE THE TEST STARTS.
```

No peeking-and-stopping, no changing the primary metric after the fact, no "let it run a bit longer" because it is almost significant.

## The Process

Create a todo per step.

### 1. Draw the funnel with real numbers (AARRR)

| Stage | Question | Example metric |
|---|---|---|
| Acquisition | Do the right people arrive? | Visitors and signup rate by channel (UTM) |
| Activation | Do they reach the aha moment? | % of signups hitting the activation event within N days |
| Retention | Do they keep getting value? | Week-1/4/8 cohort retention of the core action |
| Referral | Do they bring others? | Invites per active user, acceptance rate |
| Revenue | Do they pay and expand? | Free->paid, ARPA, expansion, churn |

- [ ] Fill in current numbers per stage, by channel and by weekly cohort.
- [ ] Pick the stage with the **largest leak that matters most** - usually activation or retention for early products. Acquisition into a leaky bucket is waste.
- [ ] North Star and input metrics come from `product-metrics`; growth work moves input metrics.

### 2. Define the aha moment and activation event
- [ ] Compare retained vs churned cohorts: which early action (how many times, within what window) best separates them? Validate with 3-5 interviews.
- [ ] Write a measurable activation event: e.g. `report_generated >= 1 within 7 days of signup_completed`.
- [ ] Shorten time-to-value: remove steps before the aha; templates/sample data; defer billing, profile and invites until after value; strong empty states (copy from `copywriting`); progressive checklist.

### 3. Write the tracking plan before code
- [ ] Event naming: `object_action`, snake_case, past tense (`project_created`). Full rules, properties, identity and privacy: `references/event-taxonomy.md`.
- [ ] Business-critical events (signup, activation, payment) fire server-side.
- [ ] Each event is an acceptance criterion in a work order and verified in the analytics tool's debug view.

### 4. Set UTM conventions
All lowercase, hyphenated, from a controlled list; links built with a template, never by hand.

| Param | Meaning | Examples |
|---|---|---|
| `utm_source` | Site or sender | `producthunt`, `hackernews`, `x`, `linkedin`, `newsletter`, `google` |
| `utm_medium` | Channel type | `social`, `email`, `cpc`, `referral`, `community`, `partner` |
| `utm_campaign` | Initiative | `launch-2026-12`, `onboarding-day3` |
| `utm_content` | Variant/placement | `hero-video`, `cta-footer`, `post-a` |
| `utm_term` | Paid keyword | paid search only |

Never put UTMs on internal links (they overwrite the original source). Pages canonical to the UTM-free URL (`seo`).

### 5. Build and prioritize the experiment backlog
- [ ] Every idea as a hypothesis: "Because [evidence], we believe [change] for [segment] will increase [primary metric] by [MDE], measured by [event]."
- [ ] Prioritize with ICE or RICE (`prioritizing-work`). Bigger swings first when traffic is low.

### 6. Design each experiment
- [ ] One primary metric; guardrails (must not worsen: refunds, errors, latency, unsubscribes, downstream activation); secondary metrics for learning only.
- [ ] Sample size from baseline, MDE, alpha (0.05) and power (0.8): `node scripts/sample-size.mjs --baseline 0.10 --mde 0.10 --relative --daily 1200`.
- [ ] Cannot reach the sample in ~2-4 weeks (6 at most)? Do not A/B test: make a bigger change, test at a higher-traffic step, or ship behind a flag and monitor with qualitative feedback.
- [ ] Write the decision rule now (ship if primary wins at the planned sample and no guardrail is significantly worse).
- [ ] Math, randomization, SRM checks, sequential testing and the experiment doc template: `references/experiment-design.md`.

### 7. Run
- [ ] Randomize by user (or account for B2B), not pageview; sticky assignment.
- [ ] Fixed duration in whole weeks; no stopping early on a peek (unless using a sequential method designed for it).
- [ ] Check sample ratio mismatch on day 1-2 and at the end; SRM = broken test, not a result.
- [ ] Behind feature flags (`operations-sre`); copy variants as deck keys (`home.hero.headline.b`).

### 8. Decide and record
- [ ] Ship, keep control, or iterate - per the pre-written rule.
- [ ] Log hypothesis, numbers (effect, CI), decision, learning in the experiment log. Inconclusive is a result: record it.

## Worked Example

Funnel (last 4 weeks): 12,000 visitors -> 1,080 signups (9%) -> 260 activated (24% of signups) -> week-4 retained 140 (54% of activated). Activation is the biggest leak: 76% of signups never reach the aha.

Data: retained users created a project from a template in their first session 3x more often. Interviews: blank-project setup takes 15 minutes.

Hypothesis: "Because retained users mostly start from templates and new users stall on blank setup, we believe opening onboarding on a template picker for new signups will increase 7-day activation from 24% to 29% (+5 pts), measured by `project_created` with `source=template` OR first `report_generated` within 7 days."

Sizing: `node scripts/sample-size.mjs --baseline 0.24 --mde 0.05 --daily 39` -> 1,222 per arm, 2,444 total, 63 days at 39 signups/day -> 9 weeks. Too long. Options taken: (a) widen the change (template picker + sample data + defer invite step) and target +8 pts -> 494 per arm, 4 full weeks; (b) ship nothing else to onboarding meanwhile to avoid interference.

<Bad>
"Variant B up 18% after 3 days (p=0.04), shipping it." - peeked, stopped early, ~120 users per arm, no guardrails, weekday-only data.
</Bad>

<Good>
"Ran 4 full weeks as planned, 548/542 users (SRM p=0.86). Activation 24.1% -> 30.6% (+6.5 pts, 95% CI +1.2 to +11.8). Guardrails flat: day-1 errors, support tickets per signup. Decision: ship. Learning: setup effort, not motivation, was the blocker; next test the invite step timing."
</Good>

## Lifecycle, Pricing, Referral (short rules)

**Lifecycle email.** Consented contacts only, easy unsubscribe, clear sender; CAN-SPAM, GDPR/ePrivacy and local law. SPF, DKIM and DMARC on the sending domain; separate transactional and marketing streams. Gmail and Yahoo bulk-sender rules (2024) require authentication, one-click unsubscribe (RFC 8058) for marketing mail, and low spam-complaint rates.

| Flow | Trigger | Goal |
|---|---|---|
| Welcome | `signup_completed` | One next step toward the aha |
| Onboarding nudge | Not activated after N hours/days | Remove the specific blocker (behavior-based) |
| Activation celebration | Activation event | Reinforce value, suggest next habit |
| Trial ending | Trial end minus 3 days | Show value received, clear upgrade path |
| Re-engagement | Inactive N days | Return with something new or useful |
| Win-back / churn survey | Cancellation | Learn why; offer the right fix |

Each email: one goal, one CTA, UTM links, plain-text part. Opens are directional only (Apple Mail Privacy Protection inflates them); optimize for downstream events.

**Pricing page.** 2-4 tiers named for segments, recommended plan highlighted; value metric that scales with value (decided with the PM); comparison grouped by job; honest annual/monthly toggle; objections FAQ; enterprise path. Events: `pricing_viewed`, `plan_selected`, `checkout_started`, `checkout_completed`. Price changes need user approval.

**Referral.** Only after retention is healthy. Ask at a moment of delight; two-sided reward tied to value where economics allow; anti-fraud limits; product loops (shareable outputs, team invites, public pages) often beat incentives. Measure referred-user activation and retention vs other channels.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "Let's buy ads to get users" | With leaky activation/retention you pay to fill a bucket with holes. Fix the biggest leak first. |
| "Track everything, decide later" | Unnamed, untyped events become noise nobody trusts. Write the tracking plan first. |
| "It's winning after 2 days, ship it" | Peeking inflates false positives far above 5%. Run to the planned sample and full weeks. |
| "Let's A/B test the button color" | Tiny effects need huge samples. Test bigger changes or ship and observe. |
| "Email everyone who ever signed up" | Only consented contacts. Complaints damage deliverability for all your mail. |
| "Activation = signed up" | Signup is not value. Define the aha from retention data. |
| "Rename the event, it reads better" | Breaks dashboards and history. Add new, migrate, deprecate old. |
| "Not significant, so the change does nothing" | Absence of evidence. Report the CI; it may be underpowered. |
| "Let it run another week, it's almost significant" | Changing the stopping rule after seeing data is p-hacking. |

## Red Flags - STOP

- A test launched without a written sample size and decision rule.
- Someone checking the dashboard daily with a "stop if significant" intent.
- Planned 50/50 split showing 52/48 on thousands of users (SRM).
- Event names in camelCase, present tense, or with UI words (`blue_button_click`).
- PII (email, name, free text) in event properties.
- UTMs on internal links.
- A "win" on the primary metric while a guardrail is worse, shipped anyway.
- Marketing email to contacts without recorded consent.

## Quick Reference

| Item | Rule |
|---|---|
| Event name | `object_action`, snake_case, past tense |
| Critical events | Server-side |
| UTM | lowercase, hyphenated, controlled list, template-built |
| Alpha / power | 0.05 / 0.8 (default) |
| n per arm (rule of thumb) | ~16 p(1-p) / delta^2 at alpha 0.05, power 0.8 |
| Duration | Whole weeks; ~2-4 typical, 6 max |
| Randomization unit | User (account for B2B) |
| SRM check | Chi-square on assignment counts; p < 0.001 = broken |
| Decision | Pre-written; primary wins and guardrails hold |

## Definition of Done Checklist

- [ ] Funnel drawn with baseline numbers per stage, channel and cohort
- [ ] Aha moment and activation event defined from data
- [ ] Tracking plan written; events in work-order acceptance criteria; verified in debug view
- [ ] UTM vocabulary and link builder in place
- [ ] Each experiment: hypothesis, primary + guardrails, sample size, duration, decision rule written before launch
- [ ] SRM checked; result and learning logged, including inconclusive ones
- [ ] Lifecycle flows behavior-triggered; consent, authentication and unsubscribe set up

## Integration

- **Before:** `product-metrics` (North Star, input metrics, targets), `positioning` (ICP, value metric input).
- **With:** `prioritizing-work` (ICE/RICE for the backlog), `copywriting` (variants as keys), `frontend-architecture` and `backend-architecture` (event implementation), `operations-sre` (feature flags), `data-analysis` (cohorts, retention curves, post-test analysis).
- **After:** `launch-planning` (events and UTMs must exist), `content-and-social` (UTM-attributed posts).
- **Shared assets:** `../superskill/templates/work-order.md`, `../superskill/templates/prd.md` (metrics section), `scripts/sample-size.mjs`.

## References

- `references/event-taxonomy.md` - naming rules, standard properties, identity, server vs client, privacy/consent, tracking-plan template, versioning, QA.
- `references/experiment-design.md` - hypothesis and doc template, sample-size math with worked numbers, MDE trade-offs, randomization, SRM, peeking and sequential tests, multiple variants, analysis and decision rules, low-traffic alternatives.
