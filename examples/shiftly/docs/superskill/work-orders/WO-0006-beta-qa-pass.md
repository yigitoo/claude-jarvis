---
id: WO-0006
title: Beta QA pass
role: qa
status: todo
priority: P0
size: S
depends_on: [WO-0002, WO-0004]
prd: docs/superskill/prd/shift-swap.md
contract: docs/superskill/contracts/shift-swap.openapi.yaml
created: 2026-11-09
---

# WO-0006 - Beta QA pass

## Goal

Evidence that the full swap flow works in a real browser before the beta invite goes out (Gate C input).

## Why

[PRD section 5](../prd/shift-swap.md#5-user-stories-and-acceptance-criteria) acceptance criteria end to end.

## Contract and interfaces

**Consumes:** staging deploy with WO-0001..WO-0004.

**Produces:** QA report with screenshots in `.superskill/reports/WO-0006.md`; regression tests for anything found.

## Acceptance criteria

- **Given** two staff and a manager on phones, **when** they run offer, claim, approve, **then** the rota and notifications are correct.
- **Given** the double-claim scenario, **then** exactly one claim wins.
- WCAG 2.2 AA spot checks pass; Core Web Vitals within PRD budgets on a mid-range phone profile.

## Out of scope

- Load testing beyond beta scale.

## Definition of Done

- [ ] Every bug found has a root-cause fix and a regression test, or a ruling

## Test plan

- Follow playbooks/engineering/qa.md with Playwright on staging.
