---
id: WO-0002
title: Manager decisions and notifications
role: backend
status: in_progress
priority: P0
size: M
depends_on: [WO-0001]
prd: docs/superskill/prd/shift-swap.md
contract: docs/superskill/contracts/shift-swap.openapi.yaml
created: 2026-11-09
---

# WO-0002 - Manager decisions and notifications

## Goal

Managers approve or decline claimed swaps and everyone involved is notified once.

## Why

[PRD US-3, US-4, US-5](../prd/shift-swap.md#5-user-stories-and-acceptance-criteria).

## Contract and interfaces

**Consumes:** `POST /swaps/{swapId}/decision`; outbox from WO-0001.

**Produces:** notifier worker (`src/workers/notify.ts`); events `swap_approved`, `swap_declined`; auto-approve rule.

## Acceptance criteria

- **Given** a claimed swap, **when** the manager approves, **then** the shift's assignee changes and both staff get one email and one push.
- **Given** a claimed swap, **when** declined with a reason, **then** the swap returns to `open` and the claimer sees the reason.
- **Given** auto-approve is on and the claimer has the role and no overtime, **when** they claim, **then** the swap is `approved` without manager action.
- **Given** the email provider is down, **when** it recovers, **then** pending notifications are sent exactly once.

## Out of scope

- SMS (ruling R-2). Notification preferences UI.

## Definition of Done

- [ ] Acceptance criteria covered by tests that failed first
- [ ] Lint, typecheck, full suite pass
- [ ] Outbox lag metric and alert wired
- [ ] Report filed

## Test plan

- Integration: decision endpoint; worker with a fake provider that fails then recovers.
- Contract: responses validated against the spec.
