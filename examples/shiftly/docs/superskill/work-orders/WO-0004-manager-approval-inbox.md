---
id: WO-0004
title: Manager approval inbox
role: frontend
status: todo
priority: P1
size: S
depends_on: [WO-0001]
prd: docs/superskill/prd/shift-swap.md
contract: docs/superskill/contracts/shift-swap.openapi.yaml
created: 2026-11-09
---

# WO-0004 - Manager approval inbox

## Goal

A manager sees claimed swaps and approves or declines each in one action.

## Why

[PRD US-3](../prd/shift-swap.md#5-user-stories-and-acceptance-criteria).

## Contract and interfaces

**Consumes:** `listSwaps?status=claimed`, `decideSwap` (mock the decision endpoint until WO-0002 lands).

**Produces:** route `/manage/swaps`; event `swap_approved` / `swap_declined` tracked client-side.

## Acceptance criteria

- **Given** claimed swaps, **when** I open the inbox, **then** each shows shift time, role, offered by and claimed by.
- **Given** I decline, **when** I submit a reason, **then** the item leaves the inbox and a toast confirms.
- **Given** the swap was already decided elsewhere (409), **then** the inbox refreshes with an explanation.

## Out of scope

- Auto-approve settings screen (follow-up).

## Definition of Done

- [ ] Tests failed first; a11y and ui-taste checklists; report filed

## Test plan

- Component tests for the decision dialog; E2E with the mock server.
