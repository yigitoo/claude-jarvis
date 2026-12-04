# Growth

## Purpose / When to use

Grow by **measuring the funnel, finding the biggest leak, and running disciplined experiments** - not by adding tactics. Growth work is shared: marketing owns acquisition and messaging, frontend/backend implement events and experiments, the PM owns the metrics plan (`playbooks/pm/metrics.md`).

Use when: defining analytics for a new product/feature, before a launch (instrumentation), when a metric stalls, when designing onboarding, lifecycle email, pricing pages or referral programs, or when the user asks "how do we get more users / convert / retain".

```
IRON LAW: NO GROWTH WORK WITHOUT A MEASURED BASELINE.
Instrument the funnel and record the current numbers before changing anything.
A change you cannot measure is an opinion.
```

## 1. Funnel model: AARRR

| Stage | Question | Example metric |
|---|---|---|
| **Acquisition** | Do the right people arrive? | Visitors by channel (UTM), signup rate by channel |
| **Activation** | Do they reach the aha moment? | % of signups reaching activation event within N days |
| **Retention** | Do they come back and keep getting value? | Week-1/4/8 cohort retention of the core action |
| **Referral** | Do they bring others? | Invites sent per active user, invite acceptance rate |
| **Revenue** | Do they pay and expand? | Free->paid conversion, ARPA, expansion, churn |

Draw the funnel with current numbers per stage, by channel and cohort. Work on the **stage with the largest leak that matters most** - usually activation or retention for early products. Acquisition into a leaky bucket is waste.

North Star metric and input metrics are set in `playbooks/pm/metrics.md`; growth work moves the input metrics.

## 2. Activation and the aha moment

- **Aha moment**: the first time a user experiences the core value (e.g. "first report generated from their own data", "first teammate commented").
- Find it with data: compare retained vs churned cohorts - which early actions (and how many, within what time) best separate them? Validate with interviews.
- **Activation event**: a measurable definition, e.g. `report_generated` >= 1 within 7 days of `signup_completed`.
- Shorten **time-to-value**: remove steps before the aha, use templates/sample data, defer setup (billing, profile, invites) until after value, good empty states (copy in the deck), progressive onboarding checklist.
- Track the setup -> aha -> habit sequence as funnel steps; fix the biggest drop first.

## 3. Analytics event taxonomy

One naming convention for every event, written into the tracking plan before code.

**Convention**: `object_action` in `snake_case`, object first, action in **past tense**: `signup_completed`, `project_created`, `invite_sent`, `plan_upgraded`, `checkout_started`. One concept = one event; distinguish with properties, not new event names (`button_clicked {button: "upgrade"}` is weaker than `upgrade_cta_clicked` only if CTA clicks matter - prefer meaningful business events over generic clicks).

**Properties**: `snake_case`; consistent types; shared context on every event (`user_id`, `anonymous_id`, `account_id`, `session_id`, `platform`, `app_version`, `utm_*` on first touch, timestamps in UTC ISO 8601). Enumerated values listed in the plan.

**Tracking plan** (table in the PRD metrics section or `docs/superskill/marketing/tracking-plan.md`):

| Event | Trigger (exact) | Properties (type) | Source (client/server) | Owner WO | Stage |
|---|---|---|---|---|---|
| `signup_completed` | Account row created and email verified | `method` (enum: email, google, github) | server | WO-0012 | Acquisition |

Rules:
- Business-critical events (signup, activation, payment) fire **server-side**; client events for UI behavior.
- Identify users on signup/login and alias the anonymous ID; group by account for B2B.
- Privacy: no PII (emails, names, free text) in event properties; respect consent (cookie banners where required, Do Not Track/GPC policy decided by the PM); document retention.
- Each event is an acceptance criterion in a work order and verified in the analytics tool (debug view), not just in code.
- Version the plan; never rename a live event silently - add the new one, migrate dashboards, deprecate the old.

## 4. UTM conventions

All five standard parameters are lowercase, hyphen-separated, from a controlled list:
- `utm_source` - the site/sender: `producthunt`, `hackernews`, `x`, `linkedin`, `newsletter`, `google`.
- `utm_medium` - the channel type: `social`, `email`, `cpc`, `referral`, `community`, `partner`.
- `utm_campaign` - the initiative: `launch-2026-12`, `black-friday-2026`, `onboarding-day3`.
- `utm_content` - the variant/placement: `hero-video`, `cta-footer`, `post-a`.
- `utm_term` - paid keyword (paid search only).

Keep the list in a shared UTM sheet; build links with a template, never by hand. Never put UTMs on internal links (they overwrite the original source). Pages canonical to the UTM-free URL (`seo.md`).

## 5. Experiments

1. **Hypothesis**: "Because [evidence], we believe [change] for [segment] will increase [primary metric] by [minimum detectable effect], measured by [event]."
2. **Primary metric** (one), **guardrail metrics** (must not get worse: e.g. refund rate, error rate, page latency, unsubscribe rate, downstream activation), **secondary** (learning only).
3. **Sample size before launch**: from baseline rate, minimum detectable effect, significance level (commonly alpha 0.05) and power (commonly 80%), using a standard calculator. If traffic cannot reach it in a reasonable time (e.g. ~2-4 weeks), do not A/B test - make a bigger change, test upstream, or ship and monitor with qualitative feedback.
4. **Run rules**: randomize by user (not pageview); fixed duration covering full weekly cycles; **no peeking** to stop early (or use a sequential method designed for it); check sample ratio mismatch (planned 50/50 actually ~50/50); one change per variant where you want to learn why.
5. **Decide**: ship if primary wins and guardrails hold; otherwise keep control. Record result, numbers, and learning in an experiment log - inconclusive is a result.
6. Implement behind feature flags (`playbooks/backend/operations.md`); copy variants as keyed variants in the copy deck (`home.hero.headline.b`).

Prioritize ideas with ICE or RICE (`playbooks/pm/prioritization.md`).

## 6. Lifecycle email

Consented contacts only; easy unsubscribe; sender identity clear; follow CAN-SPAM, GDPR/ePrivacy and local law. Set up SPF, DKIM and DMARC on the sending domain; separate transactional and marketing streams.

| Flow | Trigger | Goal |
|---|---|---|
| Welcome | `signup_completed` | One next step toward the aha moment |
| Onboarding nudges | Not activated after N hours/days | Remove the specific blocker (behavior-based, not just time-based) |
| Activation celebration | Activation event | Reinforce value, suggest next habit |
| Trial ending | Trial end minus 3 days | Show value received, clear upgrade path |
| Re-engagement | Inactive N days | Return with something new or useful |
| Win-back / churn survey | Cancellation | Learn why; offer the right fix |
| Product updates | Release (T2/T3 launches) | Feature adoption |

Each email: one goal, one CTA, UTM-tagged links, plain text alternative, tracked opens/clicks treated as directional (privacy features make opens unreliable) - optimize for downstream events.

## 7. Pricing page

- Plans named for the customer segment, 2-4 tiers, a recommended plan highlighted.
- Value metric that scales with value received (seats, projects, usage) - decided with the PM.
- Feature comparison table grouped by job, not alphabetical; limits explicit.
- Annual vs monthly toggle with savings shown honestly; currency and tax clarity.
- Objections on page: FAQ (billing, cancellation, data export, security), trial/free tier terms, money-back if offered.
- Enterprise/contact path for large buyers.
- Events: `pricing_viewed`, `plan_selected`, `checkout_started`, `checkout_completed`.
- Copy comes from the deck (`copywriting.md`); changes to prices are business decisions - user approval required.

## 8. Referral

Only after retention is healthy (people refer products they keep using).
- Ask at a moment of delight (after aha, after a success), not at signup.
- Two-sided reward tied to value (credits, extended plan) where economics allow; clear terms; anti-fraud limits (self-referral, disposable emails).
- Product-led loops often beat incentives: shareable outputs with attribution, team invites, public pages, embeds.
- Measure: invites sent per active user, acceptance rate, referred-user activation and retention (compare to other channels).

## Checklist

- [ ] Funnel drawn with baseline numbers per stage and channel
- [ ] Aha moment and activation event defined from data
- [ ] Tracking plan with naming convention; events in work-order acceptance criteria
- [ ] UTM controlled vocabulary and link builder in place
- [ ] Experiments: hypothesis, primary + guardrails, sample size, duration, decision recorded
- [ ] Lifecycle flows triggered by behavior; compliance and deliverability set up
- [ ] Pricing page events and objection FAQ
- [ ] Referral only after retention is healthy

## Red flags

| Thought | Reality |
|---|---|
| "Let's buy ads to get users" | If activation/retention leak, you pay to fill a bucket with holes. Fix the biggest leak first. |
| "Track everything, decide later" | Untyped, unnamed events become noise. Write the tracking plan first. |
| "The test is winning after 2 days, ship it" | Peeking inflates false positives. Run to the planned sample and full weeks. |
| "We'll A/B test the button color" | Tiny effects need huge samples. Test bigger changes or ship and observe. |
| "Email everyone who signed up for anything" | Only consented contacts. Spam complaints damage deliverability for all mail. |
| "Activation = signed up" | Signup is not value. Define the aha event from retention data. |
| "Rename the event, it reads better" | Breaks dashboards and history. Add, migrate, deprecate. |

## Outputs

- Metrics/tracking plan (PRD section or `docs/superskill/marketing/tracking-plan.md`) and UTM vocabulary.
- Experiment log entries; lifecycle email specs (copy keys in the deck).
- Work orders for instrumentation, experiments and flows (`templates/work-order.md`).

## Related

- `playbooks/pm/metrics.md` - North Star, HEART, targets
- `playbooks/pm/prioritization.md` - ICE/RICE for experiment backlog
- `playbooks/marketing/positioning.md`, `playbooks/marketing/copywriting.md`, `playbooks/marketing/launch.md`, `playbooks/marketing/seo.md`
- `playbooks/backend/operations.md` - feature flags
- `templates/work-order.md`, `templates/copy-deck.md`
