---
title: Shiftly private beta
slug: shiftly-beta
tier: 3
launch_date: 2026-12-14
status: draft
created: 2026-11-20
---

# Launch plan: Shiftly private beta

<!-- tier 3: invite-only beta. No public launch channels yet (see playbooks/marketing/launch.md). -->

## Goal and success metrics

- Goal: 5 cafes actively swapping shifts through Shiftly by the end of week two.
- Targets (definitions in the PRD section 7): swap adoption at least 50% per cafe; median offer-to-approved under 4 hours.

## Audience and message

- ICP: owner-managers from [positioning.md](positioning.md).
- Core message (roof line): Shift swaps that sort themselves out.
- Copy deck: [copy-deck-landing.md](copy-deck-landing.md)

## Channels

| Channel | Owner | Asset | Date/time (tz) | UTM | Status |
|---|---|---|---|---|---|
| Personal email to 5 owners | user | invite email + 2-min demo video | 2026-12-14 09:00 Europe/Istanbul | utm_source=email&utm_medium=invite&utm_campaign=beta | draft |
| In-person onboarding | user | printed QR to the staff sign-up link | 2026-12-15..19 | utm_source=qr&utm_medium=offline&utm_campaign=beta | planned |
| Product Hunt / Show HN | - | - | not this tier | - | deferred to public launch |

## Assets

- [ ] Demo video (screen recording of offer, claim, approve)
- [ ] Screenshots, OG image
- [ ] One-page staff guide

## T-minus checklist

- [ ] T-1w: landing page live, analytics events from PRD section 7 verified, support inbox ready
- [ ] T-1d: Gate C passed (WO-0006 evidence), user go/no-go, `beta_access` flag rollback tested
- [ ] T-0: send invites, monitor errors and outbox lag, reply to every owner the same day
- [ ] T+7: check targets, collect quotes with permission, retro

## Risks

| Risk | Mitigation |
|---|---|
| A cafe's CSV does not import | Collect sample files before T-0; manual import fallback |
| Staff ignore emails | Web push prompt during onboarding |

## Results (fill after)

| Metric | Target | Actual |
|---|---|---|
| Cafes swapping by week 2 | 5 | |
| Swap adoption | >= 50% | |
