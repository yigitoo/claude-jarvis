---
id: WO-0005
title: Landing page copy deck
role: marketing
status: todo
priority: P2
size: S
depends_on: []
prd: docs/superskill/prd/shift-swap.md
contract: docs/superskill/contracts/shift-swap.openapi.yaml
created: 2026-11-09
---

# WO-0005 - Landing page copy deck

## Goal

A complete, sourced copy deck for the beta landing page that frontend can render without inventing copy.

## Why

[PRD section 10 Rollout](../prd/shift-swap.md#10-rollout); positioning in [positioning.md](../marketing/positioning.md).

## Contract and interfaces

**Consumes:** positioning messaging house.

**Produces:** final keys `home.*` in [copy-deck-landing.md](../marketing/copy-deck-landing.md) (version 1.0.0).

## Acceptance criteria

- **Given** the deck, **when** reviewed, **then** every claim maps to a pillar and a proof source or is marked as a slot.
- **Given** character limits, **then** every key fits them.
- No logos, testimonials or numbers that do not exist yet.

## Out of scope

- Visual design (frontend + ui-taste).

## Definition of Done

- [ ] Reviewed against marketing/copywriting.md checklist; report filed

## Test plan

- Read-aloud test; 5-second test with two beta owners (ruling R-4).
