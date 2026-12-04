---
id: {{ID}}
title: "{{TITLE}}"
status: draft
date: {{DATE}}
---

<!-- Test plan for a feature or release. Guidance: playbooks/engineering/tdd.md, playbooks/engineering/qa.md, playbooks/engineering/verification.md -->

# Test plan: {{TITLE}}

| Field | Value |
|---|---|
| PRD | `docs/superskill/prd/{{SLUG}}.md` |
| Contract | `docs/superskill/contracts/{{SLUG}}.openapi.yaml` |
| Work orders | <!-- WO-xxxx, WO-yyyy --> |
| Environments | <!-- local, preview, staging, production smoke --> |

## Scope

- In scope: 
- Out of scope: 

## Risk areas

<!-- What is most likely to break or most costly if it breaks: money, data loss, auth, migrations, concurrency, third-party integrations. Test these hardest. -->

## Test levels

| Level | What | Tooling | Owner | Command |
|---|---|---|---|---|
| Unit | Domain logic, pure functions | | | |
| Integration | DB, queues, external APIs (sandboxed) | | | |
| Contract | Implementation matches the OpenAPI contract; FE mocks match | | | |
| Component | UI components in isolation, states | | | |
| End-to-end | Critical user journeys in a real browser | Playwright | | |
| Accessibility | WCAG 2.2 AA: axe scan + keyboard + screen reader spot check | | | |
| Performance | API p95, Core Web Vitals budgets | | | |
| Security | AuthZ matrix, input validation, dependency audit | | | |

## Traceability: acceptance criteria -> tests

| Story / criterion | Test(s) | Level | Status |
|---|---|---|---|
| US-1 / AC-1 | | | not run |

## Critical journeys (e2e)

1. <!-- e.g. Visitor signs up -> verifies email -> creates first project -> sees it listed -->

## Edge and failure cases

- [ ] Empty states, max lengths, unicode, timezones
- [ ] Network failure, timeouts, retries, duplicate submits (idempotency)
- [ ] Permission denied / other tenant's data
- [ ] Concurrent edits
- [ ] Migration on production-like data; rollback

## Test data

<!-- Fixtures, seeds, anonymized snapshots. No real PII. -->

## Entry / exit criteria

- Entry: contract frozen, environment ready, work orders in_review.
- Exit: all P0 criteria pass, no open P0/P1 bugs, evidence recorded in the PR check record (templates/pr-body.md).

## Results

| Date | Run | Pass | Fail | Notes |
|---|---|---|---|---|
| | | | | |
