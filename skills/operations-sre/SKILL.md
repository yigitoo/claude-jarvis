---
name: operations-sre
description: Use when setting up CI/CD, environments, deploys or feature flags for a project, before the first production release (Gate C), when adding a user-facing critical path that needs logs/metrics/traces, SLOs or alerts, when choosing a deploy or rollback strategy, during or after a production incident, when writing runbooks or postmortems, or when reviewing delivery health with DORA metrics - gives OpenTelemetry observability, SLO burn-rate alerting, pipeline and deploy defaults, and incident discipline.
---

# Operations and SRE

## Overview

Run the system in production so that you see problems before users report them, ship small changes safely, and recover quickly when something breaks.

**Core principle:** observability, alerting and rollback are part of the feature, not follow-ups. A path you cannot see is a path you cannot ship.

## When to Use

- New project: environments, CI, CD, telemetry, alerting
- Before the first production release and every Gate C
- A new user-facing critical path, background job, queue or integration
- Choosing deploy strategy, feature-flag rollout, rollback plan
- An incident is happening, or just happened (postmortem)
- Alerts are noisy or missed something
- Delivery health review (DORA) with the PM

**When NOT to use:**
- Capacity planning and load tests -> `scalability`
- Debugging a specific failure's root cause -> `systematic-debugging` (this skill runs the incident; that one finds the cause)
- Security incident specifics (disclosure, rotation) -> `security-hardening` / `threat-modeling` plus this incident process

## The Iron Law

```
IF YOU CAN'T SEE IT, YOU CAN'T SHIP IT.
No user-facing path goes to production without telemetry that shows it working,
an alert that fires when it doesn't, and a rehearsed way to roll it back.
```

## Process (new project or first release)

Create a todo per step.

1. **Environments:** local, CI, preview/staging, production. Same build artifact promoted through them; config only via environment (12-factor).
2. **CI** on every PR: lint, typecheck, unit + integration tests, contract tests, migrations on a fresh DB, security scans; build once. Details: `references/ci-cd.md`.
3. **CD:** automatic deploy to staging on merge; production via the chosen strategy with a health gate and one-command rollback.
4. **Telemetry:** OpenTelemetry traces + metrics + structured logs, correlated by trace ID, exported via OTLP. Setup: `references/observability-otel.md`.
5. **SLOs and burn-rate alerts** for the PRD's critical user journeys.
6. **Runbooks** for every alert and each new failure mode; on-call named, even if it is one person. Template: `references/incident-runbook.md`.
7. **Prove it before Gate C:** deploy to staging, break something on purpose (kill the worker, bad config, dependency returns 503), watch the alert fire, follow the runbook, roll back.

## Observability (summary)

OpenTelemetry's stable signals are traces, metrics and logs (plus baggage for context propagation); profiles are still in development. Instrument once, export via OTLP to any backend.

- **Traces:** auto-instrument HTTP, DB and queue clients; add spans for meaningful domain steps; propagate W3C `traceparent` across services, through queue message headers and the outbox, and into frontend error reports.
- **Metrics:** RED per endpoint (Rate, Errors, Duration histograms), USE for resources (Utilization, Saturation, Errors), queue depth **and age**, business counters from the PRD.
- **Logs:** structured JSON, one event per line: `timestamp`, `level`, `message`, `service`, `env`, `version`, `trace_id`, `span_id`, `request_id`, domain IDs. Never tokens, passwords or raw PII.
- OTel semantic conventions for attribute names; bounded label cardinality (no user IDs as metric labels).

```ts
logger.info({ event: "order.paid", orderId, amountMinor, currency, trace_id }, "order paid");
```

## SLOs and Error Budgets

- **SLI:** good events / valid events for something users feel - availability (non-5xx), latency (requests faster than X ms), freshness (job lag), correctness.
- **SLO:** target over a window, e.g. "99.9% of checkout requests succeed over 30 days". Start modest; tighten with data; never 100%.
- **Error budget** = 1 - SLO (99.9% -> 0.1%, about 43 minutes of full outage per 30 days). Budget left -> ship faster; budget burned -> reliability work first. Agree this policy with the PM before you need it.
- **Alert on burn rate, not on every error** (Google SRE Workbook, multiwindow multi-burn-rate, for a 99.9% SLO):

| Severity | Burn rate | Long window | Short window | Budget consumed |
|---|---|---|---|---|
| Page | 14.4x | 1 h | 5 min | 2% |
| Page | 6x | 6 h | 30 min | 5% |
| Ticket | 1x | 3 days | 6 h | 10% |

Both windows must exceed the threshold (the short window makes the alert reset quickly after recovery). Every page is actionable, links a runbook and is about user impact. Noisy alerts get fixed or deleted. Query examples: `references/observability-otel.md`.

## CI/CD (summary)

- Trunk-based or short-lived branches; small PRs; main always deployable (`git-workflow`).
- Order: fast checks (lint, types, unit) -> integration/contract -> build artifact tagged with the commit SHA -> scan + SBOM -> deploy.
- Migrations as a separate step before the new code (expand only), compatible with the old code (`data-modeling`).
- Cloud access via OIDC workload identity; no long-lived keys in CI.
- Preview environments per PR where cheap, so PM and reviewers verify behavior (`browser-qa`).

## Health Endpoints and Shutdown

- `/livez`: process is alive (no dependency checks - a DB outage must not trigger restart storms).
- `/readyz`: dependencies reachable and warm; returns 503 while starting and while draining.
- On `SIGTERM`: fail readiness, wait for the load balancer to notice, finish in-flight requests, stop taking jobs, close pools, exit (code in `backend-architecture` `references/patterns.md`).
- Health responses expose no versions, hostnames or dependency details publicly.

## Feature Flags

- Decouple deploy from release: merge dark -> internal users -> percentage -> everyone.
- Kinds: release (temporary), experiment (temporary, `growth-experiments`), ops kill switch (permanent), permission/entitlement (permanent).
- Every temporary flag has an owner and a removal date; stale flags are debt and risk. Default to the safe value when the flag service is down.
- Use an OpenFeature-compatible SDK or a flag service once you have more than a few flags.

## Deploy Strategies

| Strategy | How | Use when | Cost |
|---|---|---|---|
| Rolling | Replace instances gradually | Default on most platforms | Old and new run together - must be compatible |
| Blue/green | Full new environment, switch traffic at once | Fast, clean rollback needed | Double capacity during switch |
| Canary | Small % of traffic to the new version, compare SLIs, then ramp | Risky changes, high traffic | Needs good metrics and automated analysis |
| Feature-flag release | Deployed off, enabled progressively | Behavior changes, experiments | Flag hygiene |

**Post-deploy check** (every production deploy): health/readiness green; error rate and p95 vs the previous version for 10-30 minutes; key journeys smoke-tested (synthetic check or a quick browser pass for console errors and visual breakage); then mark the deploy done. Any regression -> roll back first, investigate second.

## Incidents (summary)

- **Severity** defined in the repo: SEV1 (major user impact, data loss, security breach) -> SEV3 (minor).
- **During:** one incident lead; one channel/doc with a timeline; **mitigate first** (rollback, flag off, scale, failover, block at the edge) before root cause; status updates to users for user-visible incidents.
- **Runbook** per alert: meaning, dashboards/queries, mitigations in order, escalation, how to verify recovery. Stored with the code.
- **Postmortem** for every SEV1/SEV2 within a few days: blameless; impact, timeline, root cause (`systematic-debugging`), what went well, action items with owners and due dates tracked as work orders.

Full roles, checklists, comms templates and postmortem template: `references/incident-runbook.md`.

## DORA Metrics

DORA (dora.dev) tracks five software delivery performance metrics:

| Metric | Measures | Type |
|---|---|---|
| Change lead time | Commit -> running in production | Throughput |
| Deployment frequency | How often you deploy to production | Throughput |
| Failed deployment recovery time | Time to recover from a deployment that needs immediate attention | Throughput |
| Change fail rate | Share of deployments needing an immediate fix (rollback/hotfix) | Instability |
| Deployment rework rate | Share of deployments that are unplanned, caused by a production incident | Instability |

Compute from git, CI and incident data; review trends in the retro (`../superskill/templates/retro.md`, `product-metrics`). Use them to improve the system, never to rank people. (DORA's 2025 report is titled "State of AI-assisted Software Development".)

## Gate C Operations Checklist

- [ ] Same artifact promoted staging -> production; config only via env
- [ ] CI green with tests, contract tests, scans, SBOM
- [ ] Traces, metrics, structured logs flowing with trace correlation; dashboard for the feature
- [ ] SLO defined for critical journeys; burn-rate alerts route to a human; runbooks linked from alerts
- [ ] Deploy strategy chosen; rollback rehearsed in staging; migrations expand-only for this release
- [ ] Risky behavior behind a flag with owner and removal date
- [ ] Backups/PITR on; restore drill date known (`data-modeling`)
- [ ] Post-deploy check steps written in the release plan (`../superskill/templates/release-notes.md`)
- [ ] Failure drill done: alert fired, runbook followed, rollback worked

## Worked Example: alerting for a checkout journey

<Bad>
"Alert when any 500 happens on /checkout; email the team."
Fires on every transient blip at 3 a.m., ignored by Tuesday; misses a 20% slowdown that is not a 500; no runbook; email nobody reads at night.
</Bad>

<Good>
- SLI: `checkout_success_ratio` = non-5xx and < 2 s / all valid checkout requests.
- SLO: 99.5% over 30 days (budget ~3.6 h). Agreed with the PM; error-budget policy in the RFC.
- Alerts: page at 14.4x over 1 h AND 5 min; page at 6x over 6 h AND 30 min; ticket at 1x over 3 d AND 6 h. Each links `docs/runbooks/checkout-slo-burn.md`.
- Dashboard: RED for `/checkout/*`, payment-provider latency and breaker state, queue age for order emails, deploy markers.
- Drill in staging: payment stub returns 503 for 10 minutes -> page fired at minute 6, runbook step 2 (flag `checkout.provider_b` on) restored success.
</Good>

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "We'll add monitoring after launch" | Then users are your monitoring. Instrument before Gate C. |
| "Alert on every 500" | Alert fatigue; real pages get ignored. Alert on SLO burn. |
| "Rollback = redeploy the old commit and hope" | Rehearse it. Migrations must allow it (expand/contract). |
| "Build separately for staging and prod" | You tested a different artifact. Build once, promote. |
| "Ship it Friday evening, it's small" | Small changes break too. Deploy when someone can watch the post-deploy check. |
| "Log the whole request for debugging" | You just logged tokens and PII. Log IDs and chosen fields. |
| "The postmortem should find who caused it" | Blame hides causes. Fix the system that allowed it. |
| "Our DORA numbers look bad, count deploys differently" | Gaming metrics removes the signal. |
| "Root-cause it before rolling back" | Mitigate first. Investigate on the old version. |

## Red Flags - STOP

- A production deploy with no rollback path, or a migration that blocks rollback
- An alert without a runbook link, or a runbook nobody has followed
- Logs without trace IDs; metrics with user IDs as labels
- Secrets as long-lived keys in CI variables
- A temporary flag older than its removal date
- An incident without a single lead or timeline
- A SEV1/SEV2 without a postmortem and tracked actions

## Quick Reference

| Topic | Default |
|---|---|
| Telemetry | OTel SDK, auto-instrumentation, OTLP export, JSON logs with trace_id |
| Endpoint metrics | RED histograms; queues: depth + age |
| SLO alerting | Multiwindow burn rate 14.4x/1h, 6x/6h page; 1x/3d ticket |
| Pipeline | lint -> types -> unit -> integration/contract -> build once -> scan/SBOM -> deploy |
| Deploy | Rolling + flags; canary for risky changes; post-deploy check 10-30 min |
| Rollback | One command, rehearsed; expand-only migrations |
| Incident | Lead, timeline, mitigate first, comms, blameless postmortem |
| Delivery health | DORA five metrics, trends only |

## Integration

- **Before:** `backend-architecture` (what to instrument), `data-modeling` (migrations, backups), `security-hardening` (secrets, supply chain, security logging)
- **During:** `git-workflow`, `verification-before-completion`, `browser-qa` (post-deploy smoke), `scalability` (SLO numbers, load tests)
- **After:** `shipping-releases` (release gate, rollout), `product-metrics` (DORA and business metrics), `systematic-debugging` (root cause in postmortems)
- **Shared assets:** `../superskill/templates/release-notes.md`, `../superskill/templates/retro.md`, `../superskill/templates/report.md`, `../superskill/templates/work-order.md` (postmortem actions)
- **References:** `references/observability-otel.md` (SDK setup, span/metric/log conventions, SLO queries), `references/incident-runbook.md` (roles, severity, checklists, comms, runbook and postmortem templates), `references/ci-cd.md` (pipeline YAML, environments, migrations in CD, canary analysis, rollback)

Post-deploy check adapted from garrytan/gstack canary and land-and-deploy (MIT). Rationalization-table and red-flag format adapted from obra/superpowers test-driven-development (MIT).
