---
id: WO-0004
title: Positioning, copy deck and launch plan
role: marketing
status: done
priority: P0
size: S
depends_on: []
prd: docs/superskill/prd/waitlist-mvp.md#10-go-to-market
contract: docs/superskill/marketing/copy-deck.md
owner: superskill-marketing
---

# WO-0004: Positioning, copy deck and launch plan

## Goal

Lineup has a clear position, every user-facing string the page and emails need, and a launch plan ready to execute on release day.

## Why

PRD-0001 section 10. Positioning ("the waitlist that tells you who will buy") is the product's reason to exist; the copy deck unblocks WO-0003 with final copy.

## Contract / Interfaces

### Consumes

- `docs/superskill/brief.md`, PRD-0001 goals and metrics.

### Produces

- `docs/superskill/marketing/positioning.md`
- `docs/superskill/marketing/copy-deck.md` with stable keys: `meta.*`, `hero.*`, `form.*`, `confirm.*`, `email.confirm.*`, `faq.*`
- `docs/superskill/marketing/launch-plan.md` (Tier 2, T-minus checklist, UTM scheme)

## Acceptance criteria

1. **Given** the positioning doc, **when** read, **then** it names the ICP, the current alternatives, the unique value and a one-line positioning statement.
2. **Given** the copy deck, **when** WO-0003 renders every state, **then** every string comes from a key; no key is missing.
3. **Given** the launch plan, **then** every channel has an owner, a date relative to launch, a UTM-tagged link and a success metric tied to PRD-0001 section 9.
4. **Given** any claim in the copy, **then** it is true for v0.1 (no fake logos, testimonials or numbers).

## Out of scope

- Posting, emailing or paid spend - these are the user's publish actions.

## Definition of Done

- [x] All three documents written and reviewed against `playbooks/marketing/*` checklists
- [x] Copy deck keys cross-checked with WO-0003 (`grep` of keys used in `web/`)
- [x] Report written with status and evidence

## Test plan

| Criterion | Test |
|---|---|
| 1, 4 | Reviewer pass against `playbooks/marketing/positioning.md` and `copywriting.md` checklists |
| 2 | Script: every `t("...")` key in `web/` exists in the copy deck |
| 3 | Reviewer pass against `playbooks/marketing/launch.md` |
