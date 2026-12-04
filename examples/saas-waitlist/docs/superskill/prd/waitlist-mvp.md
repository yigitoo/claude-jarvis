---
id: PRD-0001
title: Waitlist MVP
status: approved
date: 2026-11-04
---

# PRD-0001: Waitlist MVP

| Field | Value |
|---|---|
| Owner | PM |
| Size | L |
| Brief | `docs/superskill/brief.md` |
| Positioning | `docs/superskill/marketing/positioning.md` |
| Contract | `docs/superskill/contracts/waitlist-mvp.openapi.yaml` (frozen at Gate B, 2026-11-06) |

## 1. Problem

Solo makers collect waitlist emails before launch but cannot tell intent from curiosity. In 5 maker interviews, all 5 had launched to a list; 4 reported "most of the list never opened the launch email". None could say which signups were likely buyers.

## 2. Goals

1. **Adoption:** 50 active waitlists (>= 10 signups each) within 30 days of launch.
2. **Conversion:** >= 60% of signups confirm their email (signup -> confirmed), measured per waitlist.
3. **Speed:** p95 signup API latency < 300 ms; hosted page meets Core Web Vitals "good" at p75 (LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1).

## 3. Non-goals

- Custom domains, payments, team accounts, CSV export, third-party integrations.
- Anti-fraud beyond basic rate limits and disposable-domain blocking.
- A dashboard UI for makers beyond a single stats view.

## 4. Users and jobs

- **Maker (primary):** "When I'm about to launch, I want to know which people on my list actually care, so I can decide whether to launch, what to charge and who to talk to first."
- **Signup (secondary):** "When I join a waitlist, I want to know where I stand and how to move up, so I feel it is worth sharing."

## 5. User stories and acceptance criteria

### US-1: As a visitor, I want to join a waitlist with my email so that I get early access (P0)

- **Given** a published waitlist, **when** I submit a valid email, **then** I see "Check your inbox" and receive a confirmation email within 60 seconds.
- **Given** I already signed up with that email (any letter case, surrounding spaces), **when** I submit it again, **then** I see the same "Check your inbox" state and no duplicate signup is created.
- **Given** an invalid or disposable-domain email, **when** I submit, **then** I see an inline error and nothing is stored.
- **Given** a client retries the same request with the same `Idempotency-Key`, **when** it arrives, **then** the original response is returned.

### US-2: As a signup, I want to confirm my email so that my place counts (P0)

- **Given** a pending signup, **when** I open the confirmation link within 7 days, **then** my signup becomes confirmed and I see my position and referral link.
- **Given** an expired or already-used token, **when** I open it, **then** I see a friendly message and can request a new link.

### US-3: As a confirmed signup, I want to refer friends so that I move up the list (P0)

- **Given** I am confirmed, **when** someone signs up through my referral link **and confirms**, **then** I move up 5 positions (never above position 1).
- **Given** I use my own referral link, **when** I sign up again, **then** no bump is applied.

### US-4: As a maker, I want to see my waitlist's stats so that I know who is serious (P1)

- **Given** I am authenticated as the waitlist owner, **when** I open stats, **then** I see total signups, confirmed rate and the top 10 referrers by confirmed referrals.
- **Given** I am not the owner, **when** I request stats, **then** I get 404 (not 403) so waitlist existence is not leaked.

### US-5: As a maker, I want an embeddable form so that I can use my own landing page (P1)

- **Given** I paste the embed snippet, **when** the page loads, **then** the form renders, meets WCAG 2.2 AA, and posts to the same signup API.

## 6. UX notes

- Hosted page: hero (copy deck `hero.*`), signup form, social proof slot, FAQ. States: idle, submitting, success ("Check your inbox"), error (inline, announced to screen readers).
- Confirmation page: position, referral link with copy button, share buttons (X, LinkedIn, email).
- Visual register: product, calm. One hero effect maximum (ui-taste motion budget).

## 7. Functional requirements

- Email normalized (trim, lowercase) before uniqueness check; unique per waitlist.
- Position = signup order among confirmed signups, minus referral bumps (5 per confirmed referral), floor 1.
- Confirmation tokens: single use, 7-day expiry, stored hashed.
- Signup and resend endpoints rate-limited per IP and per waitlist.

## 8. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | p95 `POST /signups` < 300 ms; Core Web Vitals "good" at p75 on the hosted page |
| Availability | 99.5% monthly for public endpoints (v0.1) |
| Security / privacy | OWASP Top 10:2025 checklist; email is the only PII; delete-on-request; owner-only stats |
| Accessibility | WCAG 2.2 AA |
| i18n | English only in v0.1; strings live in the copy deck |

## 9. Metrics

| Metric | Baseline | Target | Event(s) |
|---|---|---|---|
| Active waitlists (>= 10 signups) | 0 | 50 in 30 days | `waitlist_created`, `signup_created` |
| Signup -> confirmed | n/a | >= 60% | `signup_created`, `signup_confirmed` |
| Referral K-factor (confirmed referrals per confirmed signup) | n/a | >= 0.3 | `referral_confirmed` |
| Guardrail: confirmation email delivery failures | n/a | < 2% | `email_bounced` |

## 10. Go-to-market

Tier 2 launch (Product Hunt + Show HN + X), positioning "the waitlist that tells you who will buy". Copy deck required before WO-0003 ships. Free during v0.1.

## 11. Dependencies and risks

| Risk / dependency | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Confirmation emails land in spam | M | H | Verified sending domain (SPF, DKIM, DMARC); plain-text part; monitor bounces |
| Referral abuse (self-referral, bots) | M | M | Bumps only on confirmed referrals; self-referral check; rate limits |
| Low intent signal value | M | H | Measure in Learn; interview 10 makers at day 14 |

## 12. Milestones

Contract freeze (Gate B) -> backend API and frontend page in parallel -> QA -> v0.1.0 release -> launch.

## 13. Open questions

- [x] Bump size: 5 positions per confirmed referral (ruling at Gate B, revisit with data).
- [ ] Pricing after v0.1.

## Changelog

| Date | Change | By |
|---|---|---|
| 2026-11-03 | Created | PM |
| 2026-11-04 | Approved at Gate A | User |
| 2026-11-06 | Plan review: CSV export cut to post-v0.1; duplicate-email and self-referral criteria added | PM |
