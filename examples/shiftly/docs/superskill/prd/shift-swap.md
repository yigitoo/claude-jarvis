---
title: Shift swap
slug: shift-swap
status: approved
owner: PM
created: 2026-11-04
approved: 2026-11-06
brief: docs/superskill/brief.md
positioning: docs/superskill/marketing/positioning.md
---

# PRD: Shift swap

## 1. Summary

Shiftly lets hourly staff at small cafes offer a shift they cannot work and lets qualified
colleagues claim it, with the manager approving in one tap (or by rule). It replaces swap
negotiation in group chats, starting with a 5-cafe private beta.

## 2. Problem

Intake interview with the owner (2026-11-02): "I get the swap texts at 6 am, then I have to
check who is trained on the machine." Swaps agreed in chat are not reflected in the rota, so
the wrong person shows up or nobody does. Frequency and cost are unmeasured today; the beta
will measure them (section 7).

## 3. Goals and non-goals

- Goals: (G1) staff can complete a swap without contacting the manager directly; (G2) only
  staff with the shift's role can claim it; (G3) every swap leaves an audit trail.
- Non-goals: rota creation, time tracking, payroll, native apps, multi-location transfers.

## 4. Users and jobs to be done

- Primary user: hourly staff member. Buyer and approver: owner-manager.
- JTBD (staff): When I cannot work a shift, I want someone qualified to take it, so I keep my
  job and my colleagues are not short-staffed.
- JTBD (manager): When staff swap shifts, I want to know the rota stays covered by trained
  people, so I do not have to referee every change.

## 5. User stories and acceptance criteria

| ID | Story | Priority (MoSCoW) |
|---|---|---|
| US-1 | As staff, I want to offer one of my shifts for swap so that someone else can take it | Must |
| US-2 | As staff, I want to see and claim open shifts that match my role | Must |
| US-3 | As a manager, I want to approve or decline a claimed swap in one action | Must |
| US-4 | As a manager, I want auto-approve when the claimer has the role and no overtime | Should |
| US-5 | As anyone involved, I want a notification at each step | Must |
| US-6 | As a manager, I want to import the weekly rota from CSV | Must |

**US-1 acceptance criteria**
- Given I am assigned a future shift, when I offer it with an optional note, then it appears as open to colleagues with the same role.
- Given a shift starts in less than 2 hours, when I try to offer it, then I see an error asking me to call the manager.

**US-2 acceptance criteria**
- Given an open shift for role "barista", when a staff member without that role views open shifts, then it is not listed.
- Given two colleagues claim the same shift at the same moment, when both requests arrive, then exactly one claim succeeds and the other gets a "already claimed" error.

**US-3 acceptance criteria**
- Given a claimed swap, when the manager approves, then the rota shows the new assignee and both staff are notified.
- Given a claimed swap, when the manager declines, then the shift returns to open and the claimer is notified with the reason.

## 6. UX notes

Mobile-first web. States for every list: empty ("No open shifts - nice"), loading, error,
success. WCAG 2.2 AA. Copy from `marketing/copy-deck-landing.md` and app microcopy keys there.

## 7. Metrics

- Primary: swap adoption = swaps completed in Shiftly / all swaps reported by the manager, per cafe per week.
- HEART: Task success = median minutes from offer to approved swap; Engagement = weekly active staff / staff on rota.
- Guardrails: uncovered shifts per week must not increase; manager notifications per week must not increase.
- Tracking plan: `shift_offered`, `shift_claimed`, `swap_approved`, `swap_declined`, `rota_imported`.

## 8. Non-functional requirements

p95 API latency under 300 ms at beta scale (5 cafes, ~150 staff); 99.5% monthly availability;
personal data limited to name, email, role tags; deletion on request within 30 days.

## 9. Risks and assumptions

| Risk / assumption | Likelihood | Impact | Mitigation / test |
|---|---|---|---|
| Staff ignore email notifications | Medium | High | Web push + weekly check of time-to-claim |
| CSV formats vary per cafe | High | Medium | Column mapping step; sample files from all 5 beta cafes |
| Double-claim race | Medium | High | Conditional update + idempotency keys (RFC-0001) |

## 10. Rollout

Private beta, 5 cafes, invite-only behind the `beta_access` flag. Tier 3 launch (see
`marketing/launch-shiftly-beta.md`). Rollback: disable the flag; rota data stays exportable.

## 11. Open questions

- Should claimers see who offered the shift? (default yes; revisit after beta feedback)

## 12. Decision log

| Date | Decision / ruling | Why | Cost if wrong |
|---|---|---|---|
| 2026-11-06 | Gate A: PRD approved by user | - | - |
| 2026-11-08 | Ruling: 2-hour cutoff for offering a shift | Owner's stated policy | Low - config value |
| 2026-11-10 | Ruling: email + web push, no SMS in beta | SMS cost and consent overhead | Medium - may slow claims |
