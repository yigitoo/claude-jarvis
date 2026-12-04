# Examples

## saas-waitlist - an L-sized product, idea to release

[`saas-waitlist/`](saas-waitlist/) is a complete superskill workspace for **Lineup**, a small SaaS: a hosted waitlist for indie makers with double opt-in and referral positions. It contains every document the studio writes on the way from "I have an idea" to a tagged release, filled in the way the skill would fill them. Only the `docs/superskill/` workspace is included - the application code it describes is not.

The README's [60-second session](../README.md#a-60-second-session) is the conversation that produced these files.

| Phase | Artifact | What to look at |
|---|---|---|
| 0 Intake / 1 Discover | [brief.md](saas-waitlist/docs/superskill/brief.md) | The premise challenge: "waitlist builder" became "the waitlist that tells you who will buy" |
| 1 Discover (Marketing) | [marketing/positioning.md](saas-waitlist/docs/superskill/marketing/positioning.md) | Alternatives -> unique attributes -> value -> positioning statement -> messaging house |
| 2 Define - Gate A | [prd/waitlist-mvp.md](saas-waitlist/docs/superskill/prd/waitlist-mvp.md) | Measurable goals, non-goals, Given/When/Then criteria, NFRs, metrics with events, changelog showing the plan-review cut |
| 3 Design - Gate B | [contracts/waitlist-mvp.openapi.yaml](saas-waitlist/docs/superskill/contracts/waitlist-mvp.openapi.yaml) | OpenAPI 3.1, RFC 9457 problem responses, idempotency keys, enumeration-safe signup, 404-not-403 for stats |
| 3 Design | [adr/ADR-0001-modular-monolith-on-postgres.md](saas-waitlist/docs/superskill/adr/ADR-0001-modular-monolith-on-postgres.md) | Boring-by-default architecture with an outbox, and when to revisit it |
| 3 Design (Marketing) | [marketing/copy-deck.md](saas-waitlist/docs/superskill/marketing/copy-deck.md) | Stable copy keys the frontend consumes - the "contract" between marketing and frontend |
| 4 Plan | [work-orders/](saas-waitlist/docs/superskill/work-orders/) | Five orders: two backend, one frontend, one marketing, one QA; frontmatter + Goal/Why/Contract/Acceptance/DoD/Test plan |
| 5 Build | WO-0001, WO-0003, WO-0004 run in parallel | Frontend mocks from the frozen contract; WO-0003's notes show a logged ruling |
| 6 Verify - Gate C | [WO-0005](saas-waitlist/docs/superskill/work-orders/WO-0005-end-to-end-qa-and-release-readiness.md) | Independent QA: e2e, contract tests, OWASP Top 10:2025, WCAG 2.2 AA, load |
| 7 Launch | [releases/v0.1.0.md](saas-waitlist/docs/superskill/releases/v0.1.0.md), [marketing/launch-plan.md](saas-waitlist/docs/superskill/marketing/launch-plan.md) | Release notes with an evidence table; Tier 2 launch with UTM links and a T-minus checklist |

### The dependency graph

```mermaid
flowchart LR
    WO1[WO-0001 backend<br/>Signup API] --> WO2[WO-0002 backend<br/>Opt-in + referrals]
    WO1 --> WO5[WO-0005 qa<br/>Release readiness]
    WO2 --> WO5
    WO3[WO-0003 frontend<br/>Page + form] --> WO5
    WO4[WO-0004 marketing<br/>Positioning + copy + launch] --> WO5
    WO4 -. copy keys .-> WO3
```

WO-0001, WO-0003 and WO-0004 have no dependencies, so they start in parallel the moment Gate B freezes the contract.

### Try the board on it

From a clone of this repository:

```bash
node skills/superskill/scripts/board.mjs --root examples/saas-waitlist
node skills/superskill/scripts/board.mjs --root examples/saas-waitlist --json
```

Change a `status:` to `todo` or add a `depends_on` cycle in one of the work orders to see the "Ready to start" list and the cycle check react.

### Not included

- `.superskill/` (ledger, implementer reports, review packages) is git-ignored scratch in a real project, so it is not part of the example. The release notes and WO-0005 point to where those reports would live.
- Numbers in the release notes and the README transcript are illustrative.

## Use it as a starting point

Copy the workspace into a new project and let the PM replace the content:

```bash
cp -R examples/saas-waitlist/docs/superskill your-project/docs/
```

Or start clean with `node <skill-dir>/scripts/init.mjs` and let the studio write its own.
