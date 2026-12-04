---
id: ADR-0001
title: Modular monolith on Postgres, with an outbox for email
status: accepted
date: 2026-11-05
---

# ADR-0001: Modular monolith on Postgres, with an outbox for email

## Status

Accepted on 2026-11-06 (Gate B).

## Context

PRD-0001 needs a public signup API (p95 < 300 ms), double opt-in email, referral positions and owner-only stats, for an expected 50 waitlists and low thousands of signups in the first month. The team is one maker, TypeScript end to end, on a managed hosting platform. Two hard requirements shape the design:

- A signup must never be lost if the email provider is slow or down, and one request must never send two confirmation emails.
- Position depends on confirmed order and confirmed referrals, so it must be consistent under concurrent confirmations.

## Decision

We will build **one deployable service** (modular monolith) with three modules - `waitlists`, `signups`, `notifications` - that talk through function interfaces, not HTTP.

We will use **managed Postgres** as the only datastore:

- `signups` has a unique index on `(waitlist_id, email_normalized)`; duplicates resolve through `INSERT ... ON CONFLICT DO NOTHING`.
- Position is **computed on read** from `confirmed_at` order and a count of confirmed referrals - no stored position column to keep in sync.
- Confirmation tokens are stored as SHA-256 hashes with `expires_at` and `used_at`.
- Confirmation emails use the **transactional outbox** pattern: the signup row and an `outbox` row are written in one transaction; a worker in the same service sends pending outbox rows with retries and marks them sent.
- Idempotency keys live in an `idempotency_keys` table (key, request hash, stored response, 24 h TTL).

## Consequences

- Easier: one deploy, one database, transactions across modules, simple local development and tests.
- Easier: no lost or duplicate emails when the provider fails; the outbox retries.
- Harder: computing position on read is O(signups) per waitlist - acceptable below ~100k signups per list; revisit with a materialized ranking if p95 approaches 300 ms.
- Harder: the outbox worker shares the API's process; a long email backlog competes for CPU. Split it into its own process if the backlog exceeds 1,000 rows.
- Neutral: module boundaries are enforced by lint rules (no cross-module imports except public interfaces), so a later split stays possible.

### Alternatives considered

| Option | Why not |
|---|---|
| Serverless functions + a key-value store | Uniqueness and consistent ranking would need conditional writes and a separate counter; harder to test locally. |
| Separate email microservice with a queue | Extra deploy and infrastructure for a volume a single worker handles easily. |
| Stored `position` column updated on each confirmation | Concurrent confirmations need row locks across the list; drift bugs. Compute on read until data says otherwise. |
