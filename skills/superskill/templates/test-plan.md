---
title: {{title}}
created: {{date}}
prd: 
work_orders: []
---

# Test plan: {{title}}

## Scope

What is tested, what is not (and why).

## Risks driving the plan

| Risk | Where it would show | Test that catches it |
|---|---|---|

## Levels

| Level | Tool | What | Owner |
|---|---|---|---|
| Unit | | Domain logic, pure functions | BE/FE |
| Integration | | DB, queues, external APIs (with fakes) | BE |
| Contract | | API responses match the OpenAPI contract | BE/FE |
| Component | | UI states: empty, loading, error, success | FE |
| E2E | Playwright | Critical user journeys | QA |
| Accessibility | axe + keyboard pass | WCAG 2.2 AA | FE/QA |
| Performance | Lighthouse / load test | Budgets from the PRD | FE/BE |
| Security | | AuthZ per role, input validation, secrets | BE |

## Critical journeys (E2E)

1. ...

## Test data and environments

Seed data, accounts per role, feature flags, how to reset.

## Exit criteria (Gate C)

- [ ] All P0/P1 journeys pass on staging
- [ ] No open critical/high bugs
- [ ] Budgets met; a11y checks pass
