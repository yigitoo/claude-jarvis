# Operations

**Purpose:** make the system observable, deployable many times a day, and recoverable when it breaks. Covers telemetry, SLOs, CI/CD, environments, feature flags, deploy strategies, incidents and delivery metrics.

**When to use:** any work order that adds a service, job, queue, env var or external dependency; setting up CI/CD; preparing a release (Gate C); during and after incidents; the "Learn" phase.

## The Iron Law

```
IF YOU CAN'T SEE IT, YOU CAN'T SHIP IT. IF YOU CAN'T ROLL IT BACK, YOU CAN'T SHIP IT.
```

## Telemetry (OpenTelemetry)

Use the **OpenTelemetry** SDK for your language and export via OTLP to whatever backend the team uses (Grafana stack, Honeycomb, Datadog, New Relic, SigNoz, a cloud vendor...). OTel's three signals:

| Signal | What | Minimum per service |
|---|---|---|
| **Traces** | One request across services, DB and third parties | Auto-instrument HTTP server/client and DB driver; manual spans around business steps and external calls; propagate W3C `traceparent` to the frontend and jobs |
| **Metrics** | Aggregated numbers over time | **RED** per route (Rate, Errors, Duration histogram); for queues: depth, age of oldest job, failures; for resources (**USE**): utilization, saturation, errors |
| **Logs** | Discrete events | Structured JSON, one event per line, fields: `timestamp`, `level`, `message`, `service`, `env`, `trace_id`, `span_id`, `request_id`, `user_id`/`tenant_id` (IDs, not PII) |

Log rules: no secrets, tokens, passwords or full PII ([security.md](security.md), A09); log at boundaries (request in/out, job start/end, external call failures), not every function; `error` level means "a human should look".

## SLOs and error budgets

From the Google SRE practice:
1. **Pick SLIs** that reflect user experience: availability (good requests / valid requests), latency (requests faster than threshold / valid requests), freshness for pipelines.
2. **Set SLOs** with the PM from the PRD: e.g. "99.9% of API requests succeed over 28 days", "95% of `GET /projects` under 300 ms". Don't promise 100%.
3. **Error budget** = 1 - SLO (99.9% over 28 days ~ 40 minutes of failure). Budget left: ship freely. Budget burned: prioritize reliability work.
4. **Alert on burn rate** (fast burn pages, slow burn tickets), not on every CPU spike. Every page must be actionable and link to a runbook.

## Environments

| Env | Purpose | Data |
|---|---|---|
| Local | Develop; one command up (`docker compose up` / dev script) | Seed data |
| Preview (per PR) | Review real behavior, QA ([qa.md](../engineering/qa.md)) | Seed / anonymized |
| Staging (optional) | Pre-prod checks for risky changes, integrations | Anonymized |
| Production | Users | Real |

12-factor rules: one build artifact promoted across environments; config only via env vars (validated at boot); dev/prod parity (same DB engine and major version); stateless processes; logs to stdout.

## CI/CD

Pipeline (every PR):
1. Install with lockfile (`npm ci` / equivalent), cache deps.
2. Lint, type-check, unit tests.
3. Integration tests against a real database service container.
4. Contract tests (responses vs OpenAPI) and migration up/down on a fresh DB.
5. Security: dependency audit, secret scan, SAST if configured ([security.md](security.md)).
6. Build artifact (container image or bundle); generate SBOM for releases.
7. Deploy preview; run smoke/e2e against it.

On merge to main: deploy to production automatically (or staging -> prod with a promotion step), run migrations as a separate, observable step before or after the code per expand/contract ([data.md](data.md)), then smoke checks.

Hygiene: pin third-party CI actions by commit SHA; use OIDC federation to the cloud instead of long-lived keys; keep the pipeline under ~10 minutes - slow CI kills small batches.

## Feature flags

- Ship dark, release by flag: deploy != release.
- Types: release flags (short-lived, delete after rollout), ops kill switches (long-lived), experiment flags ([growth.md](../marketing/growth.md)), permission flags (entitlements).
- Every release flag has an owner and a removal date in the work order. Stale flags are tech debt with a blast radius.
- Evaluate server-side for anything security- or billing-relevant.
- OpenFeature is a vendor-neutral flag API if you want to avoid lock-in.

## Deploy strategies

| Strategy | Use when | Rollback |
|---|---|---|
| Rolling | Default on most platforms | Redeploy previous version |
| Blue/green | Need instant switch and quick rollback | Switch traffic back |
| Canary (1% -> 10% -> 50% -> 100%) | Risky changes, high traffic | Stop and shift back; compare canary vs baseline error rate/latency |
| Flagged release | Product changes | Flip the flag |

Rollback must be one command or one click, tested. Database changes are the hard part - expand/contract keeps the previous code version compatible so rollback stays possible.

## Runbooks

For every service/job: `docs/superskill/runbooks/<service>.md` (or the project's location) with: what it does, dashboards, alerts and what each means, common failures and fixes, how to roll back, how to scale, owners/escalation. Written in the same PR that adds the service.

## Incidents

1. **Detect** (alert or user report) -> declare an incident, one incident lead, one channel.
2. **Mitigate first** (roll back, flip the flag, scale, block the abuser) - root cause later.
3. **Communicate**: status page / users for user-visible impact; timestamps in UTC.
4. **Resolve**, then a **blameless postmortem** within a few days: timeline, impact, root cause ([debugging.md](../engineering/debugging.md)), what went well, action items with owners and dates. Template: [retro](../../templates/retro.md).
5. Action items become work orders.

## Delivery metrics (DORA)

Track the five DORA software delivery metrics (dora.dev):

| Group | Metric | Meaning |
|---|---|---|
| Throughput | Change lead time | Commit to running in production |
| Throughput | Deployment frequency | How often you deploy |
| Throughput | Failed deployment recovery time | Time to recover from a deployment that needs immediate intervention |
| Instability | Change fail rate | Share of deployments needing immediate intervention (rollback, hotfix) |
| Instability | Deployment rework rate | Share of deployments that are unplanned, triggered by a production incident |

Use them to improve the system (smaller batches, faster CI, better tests), never to rank people. Review in the Learn phase with [metrics.md](../pm/metrics.md) and [delivery.md](../pm/delivery.md).

## Performance and capacity

- Load-test endpoints with PRD targets before launch (k6, Artillery, Locust, Gatling - whichever fits the stack); test with realistic data volume.
- Set resource limits (memory, connections, request body size); autoscaling rules tied to saturation metrics.
- Watch the database first: slow query log, connection count, lock waits.

## Checklist (Gate C, ops lens)

- [ ] Traces, RED metrics and structured logs live for every new route/job; verified on preview.
- [ ] SLOs defined for user-facing paths; burn-rate alerts link to runbooks.
- [ ] CI green with integration, contract, migration and security steps.
- [ ] Rollback path tested; migrations expand/contract-safe.
- [ ] New release flags have owner + removal date.
- [ ] Runbook written/updated; env vars documented in `.env.example`.
- [ ] Backups/PITR on; restore drill date recorded ([data.md](data.md)).
- [ ] Load test meets PRD targets (L work).

## Red flags

| Thought | Reality |
|---|---|
| "We'll add monitoring after launch" | Launch day is when you need it most. |
| "Alert on everything to be safe" | Alert fatigue means real pages get ignored. Alert on SLO burn. |
| "Deploy Friday evening, it's small" | Deploy when people are around to watch; small batches, any weekday. |
| "Rollback? We'll fix forward" | Sometimes - but only by choice. Always have the rollback ready. |
| "The flag can stay, it's harmless" | Every stale flag is an untested code path. Remove it. |
| "Who caused the outage?" | Blameless. Ask what in the system allowed it. |

## Outputs

- CI/CD config, dashboards, alerts, runbooks, SLO doc.
- Release notes and DORA snapshot for [delivery.md](../pm/delivery.md).
- Postmortems and resulting work orders.

Related: [backend.md](backend.md), [architecture.md](architecture.md), [security.md](security.md), [verification.md](../engineering/verification.md), [git-workflow.md](../engineering/git-workflow.md)
