---
id: RFC-0001
title: Swap flow
status: accepted
author: superskill-backend
created: 2026-11-07
prd: docs/superskill/prd/shift-swap.md
reviewers: [PM, superskill-reviewer]
---

# RFC-0001: Swap flow

## Summary

A swap is a small state machine on a `swap` row linked to a `shift`. Claims use a
conditional update so only one claimer wins; every transition writes an audit event and
enqueues notifications through a transactional outbox.

## Motivation

PRD [shift-swap](../prd/shift-swap.md) US-1..US-5. Without a single source of truth for swap
state, the double-claim race and missed notifications (the two top risks) are unavoidable.

## Goals and non-goals

- Goals: correct under concurrent claims; auditable; notifications never lost or duplicated.
- Non-goals: multi-shift trades (A gives X, B gives Y), cross-location swaps.

## Design

### Architecture (C4 context/container level)

```mermaid
flowchart LR
  Staff[Staff - browser] --> Web[Web app - Next.js]
  Manager[Manager - browser] --> Web
  Web --> API[API - modular monolith]
  API --> DB[(Postgres)]
  API --> Outbox[(outbox table)]
  Worker[Notifier worker] --> Outbox
  Worker --> Email[Email provider]
  Worker --> Push[Web push]
```

Modules inside the monolith: `rota` (import, shifts), `swaps` (state machine), `notify`.

### Data model

- `shift(id, cafe_id, starts_at, ends_at, role, assignee_id)`
- `swap(id, shift_id, offered_by, claimed_by null, status, note, version, created_at, updated_at)`
- `swap_event(id, swap_id, actor_id, from_status, to_status, at)`
- `outbox(id, topic, payload jsonb, created_at, sent_at null)`

Status: `open -> claimed -> approved | declined(-> open) ; open -> cancelled`.
All tables are new, so no expand/contract step is needed for v0.1.

### API / events

Contract: [shift-swap.openapi.yaml](../contracts/shift-swap.openapi.yaml). Operations:
`GET /v1/swaps`, `POST /v1/swaps`, `POST /v1/swaps/{swapId}/claim`,
`POST /v1/swaps/{swapId}/decision`.

### Failure modes and edge cases

- Concurrent claims: `UPDATE swap SET status='claimed', claimed_by=$1, version=version+1
  WHERE id=$2 AND status='open'` - zero rows means 409 `already-claimed`.
- Retried POSTs: `Idempotency-Key` stored per user for 24 h; replay returns the first response.
- Shift edited by a new rota import while a swap is open: the swap is cancelled and both
  parties notified.
- Email provider down: outbox rows stay unsent; worker retries with backoff; alert after 15 min.

### Security and privacy

Session auth; every swap query is scoped by `cafe_id` from the session (A01 Broken Access
Control). Role check on claim happens server-side. Input validated at the boundary (A05).
Audit events support A09 logging.

### Observability

Structured logs with `swap_id`; metrics `swap_transitions_total{to}`, outbox lag; SLO:
99% of notifications sent within 2 minutes.

## Alternatives considered

- Advisory locks per shift: works, but the conditional update is simpler and enough.
- Event sourcing for swaps: auditability for free, far more machinery than the beta needs.

## Rollout and rollback

Behind `beta_access`. Rollback = flag off; tables are additive.

## Open questions

- None blocking.

## Decisions

ADR-0001 (Postgres and a modular monolith).
