# Growth

**Purpose:** measure and improve how people find, start, get value from, keep using, pay for and recommend the product - with a clean event taxonomy, honest experiments and consent-respecting lifecycle messaging.

**Owner:** Marketing + PM (metrics definitions are shared with [`../pm/metrics.md`](../pm/metrics.md)); Frontend/Backend implement events. **Phase:** 2 Define (metrics) -> 3 Design (tracking plan) -> 5 Build -> 8 Learn.

## When to use

- Defining success metrics or a tracking plan for a PRD.
- "Analytics", "funnel", "activation", "retention", "churn", "A/B test", "pricing page", "onboarding emails", "UTM".
- After launch, when deciding what to improve next.

## The Iron Law

```
NO FEATURE OR EXPERIMENT SHIPS WITHOUT ITS EVENTS DEFINED AND TESTED, AND NO DECISION IS MADE FROM A METRIC NOBODY CAN DEFINE.
```

## 1. Frameworks - pick the lens, don't collect them

- **North Star metric** - one number that captures value delivered to customers and predicts revenue (e.g. "weekly active projects with a published release"). Plus 3-5 input metrics the team can move.
- **AARRR (pirate metrics)** - the funnel: **Acquisition** (they arrive), **Activation** (first value), **Retention** (they come back), **Revenue** (they pay), **Referral** (they bring others). Find the leakiest stage; work there.
- **HEART** (Google) - for UX quality of a feature: **Happiness, Engagement, Adoption, Retention, Task success**, each via Goals -> Signals -> Metrics.
- **Guardrail metrics** - what must not get worse while you optimize (error rate, latency, refunds, unsubscribe rate, support tickets).

Write the chosen metrics into the PRD with exact definitions (numerator, denominator, time window, segment).

## 2. Activation - find the aha

Activation is the moment a new user first gets the value promised in the positioning roof line.
1. Write the hypothesis: "Users who <do X> within <N days> retain better."
2. Check it against data when you have it (compare retention of users who did vs didn't). Correlation is a lead, not proof - confirm with an experiment.
3. Define activation precisely as an event (or set of events) with a time window.
4. Remove every step between signup and activation that is not essential: defaults, templates, sample data, deferred settings, skip-able onboarding.
5. Instrument time-to-activation and the drop-off at each onboarding step.

## 3. Analytics event taxonomy

**Naming:** `object_action`, snake_case, past tense for completed actions: `project_created`, `invite_sent`, `checkout_completed`, `plan_upgraded`. One verb list, reused (`created, updated, deleted, viewed, started, completed, sent, clicked, failed`).

**Rules**
- Track meaningful actions, not every click. Page/screen views are automatic; events are intentional.
- Prefer server-side events for anything business-critical (signup, payment, subscription changes) - ad blockers and flaky clients don't lose them.
- Properties are typed and documented: `plan: "free"|"pro"`, `source: "template"|"blank"`. IDs, not names. No free-text PII.
- Identify users after signup/login and link anonymous history; set user/account properties separately from event properties.
- B2B: track at user **and** account (workspace/org) level.
- Version the tracking plan with the code; a renamed event is a breaking change.

**Tracking plan** (lives next to the PRD; one row per event): event name, trigger (exact moment), properties + types, where fired (client/server), owner, metric(s) it feeds. Frontend/backend work orders list the events they must emit as acceptance criteria.

**Privacy and consent**
- Collect the minimum. No sensitive data in analytics.
- Respect consent where required: in many jurisdictions (e.g. under the EU's GDPR and ePrivacy rules) non-essential tracking needs prior consent. Ask the user which markets they serve; don't give legal advice - flag it for their review.
- Honor do-not-track/opt-out settings the product promises.

## 4. UTM conventions

Lowercase, hyphenated, consistent - write them down once:
| Param | Meaning | Examples |
|---|---|---|
| `utm_source` | Who sent the traffic | `producthunt`, `hackernews`, `newsletter`, `x`, `linkedin` |
| `utm_medium` | Channel type | `social`, `email`, `referral`, `cpc`, `community` |
| `utm_campaign` | The launch/campaign | `launch-2026-03`, `pricing-update` |
| `utm_content` | Variant/placement (optional) | `hero-video`, `footer-link` |
| `utm_term` | Paid keyword (optional) | |

Never put UTMs on internal links (it overwrites the real source). Keep a shared link sheet for each launch ([`launch.md`](launch.md)).

## 5. Experiments

1. **Hypothesis:** "Because <evidence>, we believe <change> for <segment> will improve <primary metric> by at least <MDE>, without hurting <guardrails>."
2. **Primary metric** (one), **guardrails** (2-4), **segment** and **exposure point** (where assignment happens).
3. **Minimum detectable effect (MDE) and sample size** computed before starting, from the baseline rate and the traffic you have. If the required sample takes months, don't A/B test - ship the better-reasoned version and watch the metric, or test something bigger.
4. **Run time** fixed in advance; cover full weekly cycles. No peeking-and-stopping when it looks good (unless using a sequential method designed for it).
5. **Check** sample ratio mismatch and that events fired correctly before reading results.
6. **Decide and log:** ship / iterate / kill, with the numbers, in the PRD decision log. Inconclusive is a valid result.

Low traffic? Prefer qualitative methods: user interviews, session recordings (with consent), 5-second tests, onboarding walkthroughs.

## 6. Lifecycle email

- **Consent first:** only email people who opted in or have an existing customer relationship where the law allows it; every marketing email has a working unsubscribe and a physical address where required (e.g. the US CAN-SPAM Act). Transactional emails (receipts, password resets) are separate from marketing.
- Core sequences: welcome (one action toward activation), activation nudges (triggered by what the user hasn't done yet), usage milestones, trial ending, win-back, product updates.
- Behavior-triggered beats calendar-blasted. One goal and one CTA per email.
- Measure clicks-to-action and downstream activation/retention, not opens alone (opens are unreliable due to privacy features in mail clients).
- Deliverability basics: authenticated sending domain (SPF, DKIM, DMARC), a real reply-to.

## 7. Pricing page

- Plans named by who they're for; 3 tiers is a common default, with one highlighted as recommended.
- Value metric that grows with the value customers get (seats, projects, usage) - explained in one line.
- Show the price, billing period, what's included and the limits; annual discount stated plainly.
- Feature comparison table below the plan cards; FAQ answers objections (cancellation, refunds, data export, security, taxes).
- One primary CTA per plan; free trial/free plan terms clear (card required or not).
- No dark patterns: no pre-checked add-ons, no hidden fees, cancellation as easy as signup.
- Track `pricing_viewed`, `plan_selected`, `checkout_started`, `checkout_completed`.

## Checklist

- [ ] North Star + inputs + guardrails defined with exact formulas
- [ ] Activation event and window defined
- [ ] Tracking plan written; events in work-order acceptance criteria
- [ ] Events verified end to end in a debug view before launch
- [ ] Consent handling matches the markets served (flagged to user)
- [ ] UTM conventions documented; launch links generated
- [ ] Experiments have hypothesis, MDE, sample size, run time before starting
- [ ] Lifecycle emails have consent, unsubscribe, one CTA each

## Red flags

| Thought | Reality |
|---|---|
| "Track everything, decide later" | You get noise and PII risk. Track what feeds a metric. |
| "The test is winning after two days, ship it" | Peeking inflates false positives. Wait for the planned sample. |
| "Open rate is up, the email works" | Opens are unreliable. Measure the action. |
| "We'll add consent later" | Retroactive consent doesn't exist. Ask the user about markets now. |
| "Sign-ups are the North Star" | Vanity metric. Measure delivered value. |
| "Hide the cancel button to reduce churn" | Dark pattern; illegal in some places and it destroys trust. |

## Links

- [`positioning.md`](positioning.md), [`launch.md`](launch.md), [`copywriting.md`](copywriting.md), [`seo.md`](seo.md)
- PM: [`../pm/metrics.md`](../pm/metrics.md), [`../pm/prd.md`](../pm/prd.md), [`../pm/prioritization.md`](../pm/prioritization.md)
- References: Dave McClure, "Startup Metrics for Pirates" (AARRR); Rodden, Hutchinson, Fu, "Measuring the User Experience on a Large Scale" (Google HEART, CHI 2010).
