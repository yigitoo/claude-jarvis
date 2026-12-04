# T-minus checklist

Reference for `launch-planning`. Dates count back from launch day (T). Copy this into `docs/superskill/marketing/launch-<slug>.md`, assign an owner to each line, and turn each line into a todo. T1 uses all of it; compressions for T2/T3 at the end.

## T-21 to T-14: decide and plan

- [ ] Positioning approved (`positioning`); one-liner and pillars final
- [ ] Tier chosen; date chosen (check: holidays in core market, big competing events, team availability for the whole PT day if using Product Hunt)
- [ ] Launch plan created from `../superskill/templates/launch-plan.md`; owners for each channel
- [ ] Goal and targets written (e.g. "400 signups, 35% activated within 7 days, 40 feedback conversations")
- [ ] Tracking plan for launch events and UTM vocabulary agreed (`growth-experiments`); link builder ready
- [ ] Copy deck for launch page, posts, emails started (`copywriting`)
- [ ] Press/creator shortlist built (T1)
- [ ] Waitlist/segments identified; consent status checked
- [ ] Mobile: if store apps are involved, submissions planned (`mobile-and-pwa` - Play closed testing can take 14+ days)

## T-14 to T-7: produce

- [ ] Demo video (30-90 s, captions), GIFs, 3-5 screenshots, OG image 1200x630, logo files
- [ ] Launch page / changelog entry built; SEO basics: title, description, canonical, OG tags, in sitemap (`seo`)
- [ ] Product Hunt page drafted; launch scheduled (up to 30 days ahead); maker comment drafted (`product-hunt.md`)
- [ ] Show HN title + maker comment drafted; no-signup demo path exists (`show-hn.md`)
- [ ] X / LinkedIn posts drafted per channel; community posts drafted per community rules
- [ ] Emails written: waitlist invite, existing users, partners; tested for rendering, links, unsubscribe
- [ ] Press pitches sent with embargo date (T1)
- [ ] Press kit page live (T1): one-liner, boilerplate, bios, screenshots, logos, contact
- [ ] Anti-slop pass on every asset
- [ ] Your community told the date (newsletter, social) - not only on the day

## T-7 to T-1: harden

- [ ] Gate C passed (`shipping-releases`)
- [ ] Production smoke test as a brand-new user on a real phone and a desktop: signup, core action, payment (if any), email delivery
- [ ] Someone outside the team completed signup to activation without help
- [ ] Capacity: rate limits, autoscaling, caching of launch page and demo, database headroom (`operations-sre`, `scalability`)
- [ ] Status page ready; error alerting routes to the on-call person for launch day
- [ ] Analytics verified end to end: click a UTM link -> event visible in the analytics tool's debug view with correct properties
- [ ] Feature flags for risky parts; rollback plan written
- [ ] Support: FAQ, canned replies, response SLA, who covers which hours (including overnight PT if relevant)
- [ ] Schedule: exact publish order and times per channel in the plan
- [ ] **User approval to publish recorded** (who, when, which assets)

## T-0: launch day

- [ ] T-30 min: final prod check (signup, core action, payment)
- [ ] Publish in planned order; post maker comments immediately
- [ ] Every link carries its UTM (or deliberate clean link with referrer tracking)
- [ ] Comment SLA met on every channel; bugs logged with links
- [ ] Hourly: errors, p95 latency, signups, activation, payment failures
- [ ] Fix-forward or flag-off per plan; communicate visible incidents honestly
- [ ] No vote solicitation anywhere; thank for feedback, not votes
- [ ] End of day: metrics snapshot + notable feedback into the plan

## T+1 to T+3

- [ ] Reply to stragglers on all channels
- [ ] Follow up personally with users who hit problems
- [ ] Ship fixes for launch bugs; tell the people who reported them
- [ ] Thank supporters and press who covered it

## T+7: week-1 report

| Metric | Target | Actual | Note |
|---|---|---|---|
| Visitors by channel (UTM/referrer) | | | |
| Signups by channel | | | |
| Activation rate (event, window) | | | |
| Paid conversions (if any) | | | |
| Errors / incidents | | | |
| Top 5 feedback themes | | | |

- [ ] Report written; compared to targets; surprises explained
- [ ] Retro from `../superskill/templates/retro.md`: per channel, repeat / change / drop
- [ ] Metrics fed into `product-metrics`

## T+14 to T+28

- [ ] Case studies with early users (with permission)
- [ ] "What we learned" roundup post (`content-and-social`)
- [ ] Nurture email sequence for signups that did not activate (`growth-experiments` lifecycle flows)
- [ ] Positioning and copy updated with customer words from launch comments
- [ ] Biggest funnel leak revealed by launch traffic -> experiment backlog

## Compressions

**T2 (1-2 weeks):** skip press kit, press pitches and Product Hunt (unless it qualifies as a relaunch), keep: positioning check, copy deck for changelog + post + segment email, assets (GIF + screenshots), Gate C, analytics check, approval, day-of hourly checks for the first 4 hours, week-1 mini report.

**T3 (same day):** changelog entry with GIF, in-app note, optional single post; release verified; approval for any public post; no report beyond adding the entry to the monthly content review.
