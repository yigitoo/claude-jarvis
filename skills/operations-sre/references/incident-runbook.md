# Incident Response, Runbooks and Postmortems

Copy the severity table and templates into the project (`docs/runbooks/` or the project's location) and adapt names. For a solo developer, all roles are one person - the steps still apply.

## 1. Severity levels

| Sev | Definition (examples) | Response | Comms |
|---|---|---|---|
| SEV1 | Major user impact: product down, data loss or corruption, security breach, payments failing for many | Page immediately, all hands, incident lead now | Status page within 15-30 min, updates every 30 min |
| SEV2 | Significant degradation: key journey failing for a subset, SLO burning fast, a major integration down | Page on-call; lead assigned | Status page if user-visible; updates hourly |
| SEV3 | Minor: non-critical feature broken, workaround exists, internal tooling down | Ticket, business hours | Internal only |

When unsure, declare the higher severity; downgrading is cheap. A vulnerability report is handled as at least SEV2 until triaged (`threat-modeling`).

## 2. Roles

| Role | Does | Does not |
|---|---|---|
| Incident lead | Owns decisions, sets priorities, declares severity, calls for help, decides when resolved | Debug hands-on (in larger incidents) |
| Operations / responders | Investigate, mitigate, report findings to the lead | Make risky changes without telling the lead |
| Comms | Status page, customer/support updates, stakeholder updates | Speculate on cause publicly |
| Scribe | Timeline with UTC timestamps: observations, actions, decisions | - |

## 3. During the incident - checklist

1. **Declare:** open the incident channel/doc, name the lead, set severity, start the timeline.
2. **Assess impact:** which users/tenants, which journeys, since when (dashboards, SLO panel, error logs by trace ID). Check recent changes first: deploys, flag flips, migrations, config, dependency status pages.
3. **Mitigate first** - in order of speed and safety:
   - Roll back the last deploy (or flip the flag off)
   - Disable the failing feature (kill switch) or shed non-critical load
   - Scale up / restart unhealthy instances (only if it addresses the evidence)
   - Fail over to a replica/region (rehearsed only)
   - Block abusive traffic at the edge
   - Rotate secrets / revoke sessions for security incidents
4. **Verify recovery** with the SLI, not with "seems fine": error ratio and latency back under thresholds for 15+ minutes.
5. **Communicate** at the cadence for the severity; say what users see, what you are doing, when the next update comes.
6. **Resolve** when impact has ended and the system is stable; keep monitoring; schedule the postmortem (SEV1/SEV2).
7. **Preserve evidence:** logs, traces, DB snapshots for data incidents, and the timeline. Do not "clean up" before the postmortem.

Do not:
- Hunt for the root cause while users are impacted and a rollback is available.
- Make several changes at once (you will not know which one helped).
- Run untested down-migrations or manual SQL on production without a second pair of eyes and a snapshot.

## 4. Status update template

```
[Investigating | Identified | Monitoring | Resolved] - <Service/feature> <degraded|unavailable>
Started: 2026-12-04 10:02 UTC
Impact: Some customers cannot complete checkout; card payments fail with an error. Other features work normally.
Current action: We have rolled back a recent change and are monitoring recovery.
Next update: 10:45 UTC or sooner.
```

Plain language, user impact first, no blame, no internal names, no speculation about cause.

## 5. Runbook template (one per alert)

```markdown
# Runbook: checkout-slo-burn

**Alert:** Checkout SLO burn rate high (14.4x/1h or 6x/6h)
**Meaning:** Checkout is failing or slow for enough users to consume >= 2% of the monthly error budget in an hour.
**Severity:** SEV2 by default; SEV1 if success ratio < 90%.

## Check
1. Dashboard: <link> - which routes, which status codes, since when; deploy markers.
2. Recent changes: `deploys last 2h` <link>, flag audit log <link>, migrations.
3. Dependencies: payment provider status page <link>; breaker state panel.
4. Traces: filter `http.route=/checkout* status=error` <link>; open 3 traces, find the failing span.

## Mitigate (in order)
1. Recent deploy correlates -> `make rollback` (or platform rollback) -> verify.
2. Payment provider errors -> flag `checkout.provider_b` ON (secondary provider) -> verify.
3. DB saturation (pool usage > 90%) -> enable shedding of non-critical routes (`SHED_NONCRITICAL=1`) -> page DB owner.
4. None of the above -> escalate to <name/rotation>.

## Verify recovery
Success ratio > 99.5% and p95 < 2 s for 15 minutes on the SLO panel.

## Escalation
On-call: <rotation>; backup: <name>; payment provider support: <link + account ID location>.

Last tested: 2026-11-28 (staging drill)
```

A runbook nobody has executed is a draft. Exercise each one in staging (drill) at least once and record the date.

## 6. Postmortem template (blameless)

```markdown
# Postmortem: <title> (SEV2) - 2026-12-04

**Status:** draft | reviewed | actions complete
**Authors:** <names>   **Reviewers:** <names>

## Summary
Two or three sentences: what happened, impact, how it was resolved.

## Impact
- Duration: 10:02-10:41 UTC (39 min)
- Users affected: ~1,200 checkout attempts failed (18% of attempts); 3 enterprise tenants contacted support
- Error budget consumed: 41% of the 30-day checkout budget
- Data: no loss; 14 orders left in `pending` reconciled manually at 11:20

## Timeline (UTC)
- 09:55 Deploy 1.42.0 (change: payment client timeout refactor)
- 10:02 First errors; 10:08 burn-rate page fires
- 10:12 Incident declared, lead: A
- 10:20 Correlated with deploy; rollback started
- 10:27 Rollback complete; error ratio falling
- 10:41 Resolved after 15 min under threshold

## Root cause
Use `systematic-debugging` evidence. Describe the mechanism, not the person:
"The refactor set the payment client timeout to 500 ms (previously 5 s). The provider's p95 is ~800 ms
during EU mornings, so ~18% of charges timed out and were not retried (non-idempotent call without key)."

## Contributing factors
- No contract test asserting client timeouts against the provider's documented latency
- Canary not used for payment changes; rolling deploy exposed all traffic within 5 minutes
- Payment calls lacked an idempotency key, so retry was unsafe

## What went well
- Burn-rate alert fired within 6 minutes; runbook step 1 identified the deploy

## Action items
| Action | Owner | Due | Work order |
| Add idempotency keys to payment calls; enable 1 retry with jitter | B | 2026-12-11 | WO-88 |
| Canary (5%) required for changes under src/payments | C | 2026-12-15 | WO-89 |
| Timeout values derived from provider SLO, asserted in tests | B | 2026-12-11 | WO-90 |

## Lessons
One paragraph on what the system should make easy or impossible next time.
```

Rules:
- Blameless: describe decisions in context ("the reviewer saw a passing test suite"), never "X forgot".
- Action items are specific, owned, dated and tracked as work orders (`../../superskill/templates/work-order.md`); review completion in the retro.
- Publish internally; share a customer-facing summary for SEV1s.

## 7. On-call basics (small teams)

- A named primary and backup per week, even if it is the same two people.
- Pages only for user impact (SLO burn) and imminent data/security risk; everything else is a ticket.
- Track pages per week and time to acknowledge; more than a couple of pages per on-call shift means alerts or reliability need work.
- Hand-off note at rotation: open incidents, noisy alerts, risky deploys planned.

## 8. Game days

Quarterly (and before big launches), in staging:
- Kill a worker mid-job -> job retried, no duplicates
- Make Redis unavailable -> app degrades to the DB, no errors
- Third party returns 503 -> breaker opens, fallback engages, alert fires
- Bad config deploy -> health check fails, rollout halts, rollback works
- Restore the DB from backup to a fresh instance -> time it against RTO

Record findings as work orders.
