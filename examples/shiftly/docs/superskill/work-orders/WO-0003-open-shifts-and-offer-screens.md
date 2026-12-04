---
id: WO-0003
title: Open shifts and offer screens
role: frontend
status: done
priority: P1
size: M
depends_on: []
prd: docs/superskill/prd/shift-swap.md
contract: docs/superskill/contracts/shift-swap.openapi.yaml
created: 2026-11-09
---

# WO-0003 - Open shifts and offer screens

## Goal

Staff can offer a shift and browse and claim open shifts on a phone.

## Why

[PRD US-1, US-2](../prd/shift-swap.md#5-user-stories-and-acceptance-criteria) and UX notes.

## Contract and interfaces

**Consumes:** `listSwaps`, `offerShift`, `claimSwap` (typed client generated from the contract; mocked until WO-0001 landed); copy keys `app.*` in [the copy deck](../marketing/copy-deck-landing.md).

**Produces:** routes `/shifts/open`, `/shifts/mine`; component `SwapCard`.

## Acceptance criteria

- **Given** open swaps for my role, **when** I open `/shifts/open`, **then** I see them newest first with infinite scroll on `next_cursor`.
- **Given** a 409 `already-claimed`, **when** I tap Claim, **then** I see `app.error.already_claimed.message` and the card disappears.
- Empty, loading and error states use the copy deck keys; all actions work with keyboard only.

## Out of scope

- Manager inbox (WO-0004).

## Definition of Done

- [x] Component tests failed first; Playwright happy path
- [x] WCAG 2.2 AA checks and ui-taste review checklist
- [x] Report filed: DONE

## Test plan

- Component: SwapCard states. E2E: offer then claim against the mock server.
