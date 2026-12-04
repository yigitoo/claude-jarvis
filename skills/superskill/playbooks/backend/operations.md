# Operations

## Purpose / When to use

Run the system in production: observability, SLOs, CI/CD, environments, feature flags, deploys, incidents and delivery metrics. Use it when setting up a new project's pipeline, before the first production release (Gate C), when adding a user-facing critical path, during an incident, and when the PM reviews delivery health.

```
IRON LAW: IF YOU CAN'T SEE IT, YOU CAN'T SHIP IT.
No user-facing path goes to production without telemetry that shows it working,
an alert that fires when it doesn't, and a known way to roll it back.
```

## Process (new project or first release)

1. **Environments**: local, CI, preview/staging, production - same build artifact promoted through them; config via env vars (12-factor).
2. **CI**: on every PR run lint, typecheck, unit + integration tests, contract tests, migrations on a fresh DB, security scans; build once.
3. **CD**: automated deploy to staging on merge; production via the chosen strategy with a health gate and one-command rollback.
4. **Telemetry**: OpenTelemetry traces + metrics + structured logs, correlated by trace ID, exported via OTLP.
5. **SLOs and alerts** for the critical user journeys in the PRD.
6. **Runbooks** for every alert and each new failure mode; on-call/contact named, even if it is one person.
7. **Verify** before Gate C: deploy, break something on purpose in staging (kill the worker, wrong config), watch the alert fire, roll back.

## Observability with OpenTelemetry

OpenTelemetry's stable signals are traces, metrics and logs (plus baggage for context propagation); profiles are still in development. Vendor-neutral: instrument once, export via OTLP to any backend (Grafana stack, Honeycomb, Datadog, cloud-native tools).

- **Traces**: auto-instrument HTTP, DB and queue clients; add spans around meaningful domain steps; propagate W3C `traceparent` across services, queues (in message headers) and to the frontend error reports.
- **Metrics**: RED per endpoint (Rate, Errors, Duration histograms) and USE for resources (Utilization, Saturation, Errors); queue depth and age; business counters from the PRD (signups, orders).
- **Logs**: structured JSON, one event per line, with `timestamp`, `level`, `message`, `service`, `env`, `version`, `trace_id`, `span_id`, `request_id`, and domain IDs. Never tokens, passwords or raw PII.
- Use OTel semantic conventions for attribute names; keep metric label cardinality bounded (no user IDs as labels).

```ts
logger.info({ event: "order.paid", orderId, amountMinor, currency, trace_id }, "order paid");
```

## SLOs and error budgets

- **SLI**: a ratio of good events to valid events for something users feel - availability (non-5xx), latency (requests faster than X ms), freshness (job lag), correctness.
- **SLO**: target over a window, e.g. "99.9% of checkout requests succeed over 30 days". Start modest; tighten with data. 100% is never the target.
- **Error budget** = 1 - SLO (99.9% -> 0.1%, about 43 minutes of full outage per 30 days). Budget left -> ship faster; budget burned -> prioritize reliability work (agree this policy with the PM).
- **Alert on burn rate, not on every error** (Google SRE Workbook, multiwindow multi-burn-rate, for a 99.9% SLO): page at 14.4x burn over 1 h (short window 5 min) and 6x over 6 h (30 min); ticket at 1x over 3 days (6 h).
- Every page must be actionable, link a runbook, and be about user impact. Noisy alerts get fixed or deleted.

## CI/CD

- Trunk-based or short-lived branches; small PRs; main always deployable (`playbooks/engineering/git-workflow.md`).
- Pipeline order: fast checks first (lint, types, unit), then integration/contract, then build artifact (container image or bundle) tagged with the commit SHA, scan it, SBOM, deploy.
- Migrations run as a separate step before the new code (expand), compatible with the old code (`data.md`).
- Secrets via OIDC/workload identity and the secret manager - no long-lived cloud keys in CI.
- Preview environments per PR for frontend (and backend where cheap) let the PM and reviewers verify behavior.

## Feature flags

- Decouple deploy from release: merge dark, enable for internal users, then a percentage, then everyone.
- Kinds: release (temporary), experiment (temporary, `playbooks/marketing/growth.md`), ops kill switch (permanent), permission/entitlement (permanent).
- Every temporary flag has an owner and a removal date; stale flags are debt and risk. Default to the safe value when the flag service is down.
- Use a flag service or OpenFeature-compatible SDK rather than ad-hoc env checks once you have more than a few.

## Deploy strategies

| Strategy | How | Use when | Cost |
|---|---|---|---|
| Rolling | Replace instances gradually | Default on most platforms | Old and new run together - must be compatible |
| Blue/green | Full new environment, switch traffic at once | Fast, clean rollback needed | Double capacity during switch |
| Canary | Small % of traffic to new version, watch SLIs, then ramp | Risky changes, high traffic | Needs good metrics and automated analysis |
| Feature-flag release | Code deployed off, enabled progressively | Behavior changes, experiments | Flag hygiene |

**Post-deploy check** (every production deploy): health/readiness green; error rate and p95 latency vs the previous version for 10-30 minutes; key journeys smoke-tested (synthetic check or a quick browser pass of the main pages for console errors and visual breakage); then mark the deploy done. Any regression -> roll back first, investigate second.

## Incidents, runbooks, postmortems

- **Severity**: SEV1 (major user impact/data loss/security) -> SEV3 (minor). Define in the repo.
- **During**: one incident lead; a timeline in one channel/doc; mitigate first (rollback, flag off, scale, failover) before root cause; communicate status to users for user-visible incidents (status page).
- **Runbook** per alert: what it means, dashboards/queries to check, mitigations in order, escalation, how to verify recovery. Store with the code (`docs/runbooks/` or the project's location).
- **Postmortem** for every SEV1/SEV2 within a few days: blameless; impact, timeline, root cause (`playbooks/engineering/debugging.md`), what went well, action items with owners and due dates tracked as work orders.

## DORA metrics

DORA (dora.dev) tracks five software delivery performance metrics:

| Metric | Measures | Type |
|---|---|---|
| Change lead time | Commit -> running in production | Throughput |
| Deployment frequency | How often you deploy to production | Throughput |
| Failed deployment recovery time | Time to recover from a deployment that needs immediate attention | Throughput |
| Change fail rate | Share of deployments needing an immediate fix (rollback/hotfix) | Instability |
| Deployment rework rate | Share of deployments that are unplanned, caused by a production incident | Instability |

Compute them from git, CI and incident data; review trends in the retro (`playbooks/pm/delivery.md`, `playbooks/pm/metrics.md`). Use them to improve the system, never to rank people. (DORA's 2025 report is titled "State of AI-assisted Software Development".)

## Gate C operations checklist

- [ ] Same artifact promoted staging -> production; config only via env
- [ ] CI green with tests, contract tests, scans, SBOM
- [ ] Traces, metrics, structured logs flowing with trace correlation; dashboard for the feature
- [ ] SLO defined for critical journeys; burn-rate alerts route to a human; runbooks linked
- [ ] Deploy strategy chosen; rollback tested in staging; migrations expand-only for this release
- [ ] Risky behavior behind a flag with owner and removal date
- [ ] Backups/PITR on and restore drill date known (`data.md`)
- [ ] Post-deploy check steps written in the release plan

## Red flags

| Thought | Reality |
|---|---|
| "We'll add monitoring after launch" | Then users are your monitoring. Instrument before Gate C. |
| "Alert on every 500" | Alert fatigue; real pages get ignored. Alert on SLO burn. |
| "Rollback = redeploy the old commit and hope" | Rehearse rollback. Migrations must allow it (expand/contract). |
| "Build separately for staging and prod" | You tested a different artifact. Build once, promote. |
| "Ship it Friday evening, it's small" | Small changes break too. Deploy when someone can watch the post-deploy check. |
| "Log the whole request for debugging" | You just logged tokens and PII. Log IDs and fields you chose. |
| "The postmortem should find who caused it" | Blame hides causes. Fix the system that allowed it. |
| "Our DORA numbers look bad, let's count deploys differently" | Metrics are for learning; gaming them removes the signal. |

## Outputs

- CI/CD config, OTel setup, dashboards, SLO + alert definitions, runbooks, release/rollback plan, postmortems with action items

## Related

- `playbooks/backend/data.md` (migrations, backups), `playbooks/backend/security.md` (logging, secrets, supply chain), `playbooks/backend/architecture.md`
- `playbooks/pm/delivery.md` (release gate, retro), `playbooks/pm/metrics.md`, `playbooks/engineering/verification.md`, `playbooks/engineering/debugging.md`
- `templates/release-notes.md`, `templates/retro.md`

Post-deploy check adapted from garrytan/gstack canary and land-and-deploy (MIT).
