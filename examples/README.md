# Example: Shiftly, from one sentence to a private beta

This is a complete, worked superskill run for a **fictional** product: *Shiftly*, shift-swap
scheduling for small cafes. Every file below was produced from the real templates in
[`skills/superskill/templates/`](../skills/superskill/templates/) and follows the playbooks.
The product, the cafes and the quotes are invented for illustration; no numbers here are real data.

Want prompts to try in your own project? See [prompts.md](prompts.md).

## 1. The request and intake

```text
You:   Build me an app so my cafe staff can swap shifts without texting me at 6 am.

Agent: Using superskill: full pipeline - intake first, then a PRD for your approval.
       I looked around first: empty repo, no stack yet. One question at a time:
       1) What actually goes wrong today - the texting, or shifts ending up uncovered?
You:   Both. Sometimes the new guy ends up alone on the espresso machine.
Agent: 2) Do you already have a rota somewhere?
You:   A spreadsheet I export every week.
Agent: 3) Who should be allowed to say yes to a swap?
You:   Me, but honestly if they're trained I don't care.
Agent: The better product inside the request: not "a scheduling app" but swaps that keep
       the rota covered by trained people. Three approaches:
         1. Swap marketplace on top of your existing rota (recommended, weeks)
         2. Full scheduling suite (months, competes with mature tools)
         3. Chat bot that parses swap messages (fast, fragile)
       Size: L (new product, FE + BE + launch). Brief written: docs/superskill/brief.md
You:   Go with 1.
```

Output: [brief.md](shiftly/docs/superskill/brief.md). Marketing starts in parallel at
Discover: [positioning.md](shiftly/docs/superskill/marketing/positioning.md).

## 2. Gate A - the PRD

The PM writes [prd/shift-swap.md](shiftly/docs/superskill/prd/shift-swap.md): goals and
non-goals, JTBD, stories US-1..US-6 with Given/When/Then, metrics (swap adoption, time to
approved swap, guardrails), NFRs with numbers, risks and rollout. The user approves it -
that is **Gate A**, recorded in the PRD's decision log.

## 3. Gate B - design, contract freeze, plan review

- Design: [RFC-0001 swap flow](shiftly/docs/superskill/rfc/RFC-0001-swap-flow.md) and
  [ADR-0001 Postgres and a modular monolith](shiftly/docs/superskill/adr/ADR-0001-postgres-and-modular-monolith.md).
- Contract: [shift-swap.openapi.yaml](shiftly/docs/superskill/contracts/shift-swap.openapi.yaml)
  (OpenAPI 3.1, RFC 9457 problem details, cursor pagination, `Idempotency-Key` on every POST).
- Plan review (CEO/scope, design, eng, devex lenses) batches the only taste call for the user:

```text
Agent: Plan review done. 11 mechanical fixes applied. One decision for you:
       Auto-approve swaps when the claimer has the role and no overtime? (recommended: yes,
       off by default per cafe)
You:   Yes.
Agent: Gate B passed. Contract frozen 2026-11-09. Writing work orders.
```

## 4. Work orders and the board

Six orders, written with `new.mjs wo "<title>" --role <role>`:

| ID | Role | Work order |
|---|---|---|
| WO-0001 | backend | [Swap API and data model](shiftly/docs/superskill/work-orders/WO-0001-swap-api-and-data-model.md) |
| WO-0002 | backend | [Manager decisions and notifications](shiftly/docs/superskill/work-orders/WO-0002-decisions-and-notifications.md) |
| WO-0003 | frontend | [Open shifts and offer screens](shiftly/docs/superskill/work-orders/WO-0003-open-shifts-and-offer-screens.md) |
| WO-0004 | frontend | [Manager approval inbox](shiftly/docs/superskill/work-orders/WO-0004-manager-approval-inbox.md) |
| WO-0005 | marketing | [Landing page copy deck](shiftly/docs/superskill/work-orders/WO-0005-landing-page-copy-deck.md) |
| WO-0006 | qa | [Beta QA pass](shiftly/docs/superskill/work-orders/WO-0006-beta-qa-pass.md) |

Frontend started on day one against a mock generated from the frozen contract, so WO-0003
finished before the real backend existed. Mid-build, this is the real output of
`node skills/superskill/scripts/board.mjs --project examples/shiftly`:

```text
superskill board - docs/superskill/work-orders
6 work orders, 2 done (33%)

TODO (3)
  WO-0006  P0  S  qa        Beta QA pass  (after WO-0002, WO-0004)
  WO-0004  P1  S  frontend  Manager approval inbox  (after WO-0001)
  WO-0005  P2  S  marketing Landing page copy deck

IN PROGRESS (1)
  WO-0002  P0  M  backend   Manager decisions and notifications  (after WO-0001)

REVIEW (0)
  -

DONE (2)
  WO-0001  P0  M  backend   Swap API and data model
  WO-0003  P1  M  frontend  Open shifts and offer screens

BLOCKED (0)
  -

READY TO START (2)
  WO-0004  P1  S  frontend  Manager approval inbox  (after WO-0001)
  WO-0005  P2  S  marketing Landing page copy deck

WAITING ON DEPENDENCIES (1)
  WO-0006  waits on WO-0002, WO-0004
```

## 5. Build - rulings instead of stalls

After Gate A the PM decides ambiguities itself and logs them in `.superskill/ledger.md`
(git-ignored scratch). An excerpt:

```text
R-1  2026-11-08  2-hour cutoff for offering a shift - owner's stated policy - cost if wrong: low (config)
R-2  2026-11-10  Email + web push, no SMS in beta - SMS cost and consent overhead - cost if wrong: medium
R-3  2026-11-11  Idempotency keys kept 24 h - covers mobile retries - cost if wrong: low
R-4  2026-11-20  5-second test with two beta owners for the landing copy - cheap signal - cost if wrong: low
```

Each work order goes to a fresh agent (`superskill-backend`, `superskill-frontend`,
`superskill-marketing`), then to `superskill-reviewer`, which re-runs the checks itself
instead of trusting the report. Copy is a contract too: frontend renders keys from
[copy-deck-landing.md](shiftly/docs/superskill/marketing/copy-deck-landing.md) and never invents claims.

## 6. Gate C and launch

WO-0006 produces browser QA evidence (offer, claim, approve on phones; the double-claim race;
WCAG 2.2 AA spot checks). With the review panel and that evidence, the PM asks the user for
the go/no-go - **Gate C**. Then:

- [launch-shiftly-beta.md](shiftly/docs/superskill/marketing/launch-shiftly-beta.md) - a tier 3, invite-only launch with a T-minus checklist.
- [releases/v0-1-0.md](shiftly/docs/superskill/releases/v0-1-0.md) - user-facing release notes.

## 7. Learn

Two weeks after the invites, the PM reads the PRD metrics (swap adoption, time to approved
swap, the guardrails), fills in the launch plan's results table, and runs a retro with
`new.mjs retro "Beta week 2"`. The next bets go back into Discover.

## Files in this example

```text
shiftly/docs/superskill/
  brief.md
  prd/shift-swap.md
  rfc/RFC-0001-swap-flow.md
  adr/ADR-0001-postgres-and-modular-monolith.md
  contracts/shift-swap.openapi.yaml
  work-orders/WO-0001 .. WO-0006
  marketing/positioning.md  copy-deck-landing.md  launch-shiftly-beta.md
  releases/v0-1-0.md
```
