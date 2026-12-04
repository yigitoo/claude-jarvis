---
title: Shiftly
created: 2026-11-02
size: L
status: approved
---

# Brief: Shiftly

<!-- The output of pm/intake.md. Short. One page. size: XS | S | M | L -->

## The request (in the user's words)

> "Build me an app so my cafe staff can swap shifts without texting me at 6 am."

## Why (the real goal)

The owner-manager of a small cafe spends time every week brokering shift swaps over group
chat, and swaps sometimes leave a shift uncovered or put an untrained person on the bar.
The real goal is **fewer uncovered shifts with less manager effort**, not "a scheduling app".
Why now: the owner is opening a second location and the chat-based process will not scale.

## Who it is for

Owner-managers of independent cafes and small food businesses (1-3 locations, 8-40 hourly
staff) who already publish a weekly rota, usually as a spreadsheet or photo.

## Approaches considered

| Approach | Effort | Pros | Cons |
|---|---|---|---|
| 1 (recommended) Shift-swap marketplace on top of an imported rota | M-L | Solves the actual pain; small surface; staff self-serve | Needs a rota import |
| 2 Full scheduling suite (build rotas, time clock, payroll) | XL | Bigger market | Competes with mature tools; months before value |
| 3 Group-chat bot that parses swap messages | S | Fast to try | Fragile parsing; no approval trail |

**Chosen:** 1, because it removes the manager's pain in weeks and keeps option 2 open later.

## Scope

- In: import a weekly rota (CSV), staff post a shift for swap, colleagues with the right role
  claim it, manager approves or auto-approve rules, notifications (email + web push), audit log.
- Out: building rotas, time clock, payroll, native mobile apps (responsive web only), multi-language.

## Constraints

Solo founder plus agents; 6 weeks to a private beta; TypeScript preferred; EU customers, so
GDPR basics (minimal personal data, deletion on request); budget for one managed Postgres.

## Success looks like

In the beta, at least half of swap requests at each cafe go through Shiftly instead of chat,
and the median time from request to approved swap is under 4 hours (definitions in the PRD).

## Open questions / assumptions

- ASSUMPTION: staff will use a web link from a notification without installing an app.
- ASSUMPTION: role tags (barista, kitchen, floor) are enough to say who may cover a shift.
