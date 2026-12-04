---
id: WO-0002
title: Double opt-in and referral positions
role: backend
status: done
priority: P0
size: M
depends_on: [WO-0001]
prd: docs/superskill/prd/waitlist-mvp.md#us-2
contract: docs/superskill/contracts/waitlist-mvp.openapi.yaml
owner: superskill-backend
---

# WO-0002: Double opt-in and referral positions

## Goal

A signup confirms by email and immediately sees their position and referral link; confirmed referrals move the referrer up the list.

## Why

PRD-0001 US-2 and US-3 (P0). Confirmed signups and referral depth are the intent signal the product is positioned on.

## Contract / Interfaces

### Consumes

- WO-0001 outputs: `signups` table, `outbox` rows of type `confirmation_email`.
- Contract operations `confirmSignup`, `resendConfirmation`; schema `SignupStatus`.
- Copy deck keys `email.confirm.subject`, `email.confirm.body` (WO-0004).

### Produces

- Outbox worker sending confirmation emails with retries (exponential backoff, max 5 attempts).
- `POST /v1/waitlists/{slug}/confirmations` -> 200 `SignupStatus`; 410 for expired/used tokens.
- `POST /v1/waitlists/{slug}/confirmations/resend` -> always 202.
- Module function `signups.position(signupId): Promise<number>` (computed on read, ADR-0001).

## Files

- Create: `src/modules/notifications/*`, `src/modules/signups/confirm.ts`, `src/modules/signups/position.ts`, `migrations/0002_tokens_referrals.sql`
- Test: `test/confirm.test.ts`, `test/position.test.ts`, `test/contract/confirmations.contract.test.ts`

## Acceptance criteria

1. **Given** a pending signup, **when** the token from the email is posted within 7 days, **then** 200 with `position`, `referral_url`, and the token can never be used again.
2. **Given** an expired or used token, **when** posted, **then** 410 Problem Details with type `.../problems/token-expired`.
3. **Given** A is confirmed and B signs up with A's `referral_code` and confirms, **then** A's position improves by 5, floored at 1.
4. **Given** A signs up again with A's own referral code, **then** no bump is applied.
5. **Given** two confirmations race on the same waitlist, **then** positions are consistent (no duplicates, no gaps) - computed on read.
6. **Given** the email provider fails twice, **then** the outbox retries and exactly one email is sent.

## Out of scope

- Share buttons and confirmation page UI (WO-0003). Maker stats endpoint (post-v0.1).

## Definition of Done

- [x] All acceptance criteria met and covered by tests written first
- [x] Contract honored exactly
- [x] Lint, typecheck and full test suite pass - output pasted in the report
- [x] Tokens stored hashed (SHA-256), single use; no PII in logs
- [x] Report written with status, files changed, evidence

## Test plan

| Criterion | Test (type, file or command) |
|---|---|
| 1, 2 | integration, `test/confirm.test.ts` |
| 3, 4, 5 | unit + integration, `test/position.test.ts` (includes a concurrent-confirmation test) |
| 6 | integration with a fake provider that fails twice |

Command: `npm test && npm run test:contract`
