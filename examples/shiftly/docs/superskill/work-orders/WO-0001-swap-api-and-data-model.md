---
id: WO-0001
title: Swap API and data model
role: backend
status: done
priority: P0
size: M
depends_on: []
prd: docs/superskill/prd/shift-swap.md
contract: docs/superskill/contracts/shift-swap.openapi.yaml
created: 2026-11-09
---

# WO-0001 - Swap API and data model

## Goal

Staff can offer, list and claim swaps through the API exactly as the contract defines.

## Why

[PRD US-1, US-2](../prd/shift-swap.md#5-user-stories-and-acceptance-criteria); design in [RFC-0001](../rfc/RFC-0001-swap-flow.md).

## Contract and interfaces

**Consumes:** `GET /swaps`, `POST /swaps`, `POST /swaps/{swapId}/claim` in [the contract](../contracts/shift-swap.openapi.yaml); ADR-0001.

**Produces:** tables `shift`, `swap`, `swap_event`, `outbox`; module `src/modules/swaps`; outbox topics `swap.offered`, `swap.claimed`.

## Acceptance criteria

- **Given** a staff member with a shift starting in more than 2 hours, **when** they POST /swaps, **then** 201 and status `open`.
- **Given** a shift starting in less than 2 hours, **when** offered, **then** 422 with problem type `too-late`.
- **Given** two simultaneous claims, **when** both hit the API, **then** one gets 200 and the other 409 `already-claimed`.
- **Given** a claimer without the shift's role, **when** they claim, **then** 403 `role-mismatch`.
- **Given** a repeated POST with the same Idempotency-Key, **then** the first response is returned and no second row exists.

## Out of scope

- Manager decisions and notifications (WO-0002).

## Definition of Done

- [x] Acceptance criteria covered by tests that failed first
- [x] Lint, typecheck, full suite pass (see report)
- [x] Security checklist: every query scoped by cafe_id
- [x] Report filed: DONE

## Test plan

- Unit: state machine transitions.
- Integration: Postgres in a container; concurrency test with 20 parallel claims.
- Contract: responses validated against the OpenAPI file.

## Notes for the implementer

Use the conditional update in RFC-0001, not locks. Ruling R-3: idempotency keys kept 24 h.
