---
id: WO-0001
title: Signup API and persistence
role: backend
status: done
priority: P0
size: M
depends_on: []
prd: docs/superskill/prd/waitlist-mvp.md#us-1
contract: docs/superskill/contracts/waitlist-mvp.openapi.yaml
owner: superskill-backend
---

# WO-0001: Signup API and persistence

## Goal

A visitor can join a published waitlist through `POST /v1/waitlists/{slug}/signups` and the signup is stored exactly once, with a confirmation email queued.

## Why

PRD-0001 US-1 (P0). Everything else - confirmation, positions, the page - builds on a reliable, enumeration-safe signup.

## Contract / Interfaces

### Consumes

- Contract operations `getWaitlist`, `createSignup` (frozen 2026-11-06).
- ADR-0001: modular monolith, Postgres, transactional outbox.

### Produces

- `GET /v1/waitlists/{slug}` and `POST /v1/waitlists/{slug}/signups` exactly as specified (202 `{status: "confirmation_sent"}` for new and duplicate emails).
- Tables `waitlists`, `signups` (unique `(waitlist_id, email_normalized)`), `outbox`, `idempotency_keys` with forward-only migrations.
- Module function `signups.create(input): Promise<SignupAccepted>` and outbox row type `confirmation_email` (consumed by WO-0002).
- Problem Details helper `problem(res, {type, title, status, detail, errors})` emitting `application/problem+json`.

## Files

- Create: `src/modules/waitlists/*`, `src/modules/signups/*`, `src/http/problem.ts`, `src/http/idempotency.ts`, `migrations/0001_init.sql`
- Modify: `src/http/routes.ts`
- Test: `test/signups.create.test.ts`, `test/contract/signups.contract.test.ts`

## Acceptance criteria

1. **Given** a published waitlist, **when** a valid email with `consent: true` is posted, **then** the API returns 202 with `{status: "confirmation_sent"}` and one `signups` row plus one `outbox` row exist, written in one transaction.
2. **Given** `" Ada@Example.com "` is already signed up as `ada@example.com`, **when** it is posted again, **then** the response is the same 202 and no new rows are created.
3. **Given** a disposable-domain or malformed email, **when** posted, **then** 422 Problem Details with `errors[0].pointer = "/email"` and nothing is stored.
4. **Given** the same `Idempotency-Key` and body, **when** retried within 24 h, **then** the stored response is returned; with a different body, 422.
5. **Given** an unknown or unpublished slug, **when** posted, **then** 404 Problem Details.
6. **Given** more than 10 signups per minute from one IP to one waitlist, **when** the 11th arrives, **then** 429 with `Retry-After`.

## Out of scope

- Sending email and confirming (WO-0002). Positions and referrals (WO-0002). Maker auth and stats (post-v0.1 order; contract only).

## Definition of Done

- [x] All acceptance criteria met and covered by tests written first (playbooks/engineering/tdd.md)
- [x] Contract honored exactly (contract tests validate responses against the OpenAPI file)
- [x] Lint, typecheck and full test suite pass - output pasted in the report
- [x] No new warnings or console errors; no secrets committed
- [x] Security checks for this role done (input validation, rate limit, no enumeration)
- [x] Docs updated (README API section)
- [x] Report written with status, files changed, evidence

## Test plan

| Criterion | Test (type, file or command) |
|---|---|
| 1 | integration, `test/signups.create.test.ts` "stores signup and outbox in one tx" |
| 2 | integration, "normalizes and dedupes email" |
| 3 | unit + contract, "rejects disposable domains with 422 problem" |
| 4 | integration, "replays idempotent response / 422 on body mismatch" |
| 5 | contract, "404 problem for unknown slug" |
| 6 | integration, "rate limits per IP per waitlist" |

Command: `npm test && npm run test:contract`

## Notes

- Review fix loop 1/3: reviewer found the email was normalized after the uniqueness check in one code path; fixed with a regression test (criterion 2).
