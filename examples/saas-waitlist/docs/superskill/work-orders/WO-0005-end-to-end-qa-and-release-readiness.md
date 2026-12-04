---
id: WO-0005
title: End-to-end QA and release readiness
role: qa
status: done
priority: P0
size: S
depends_on: [WO-0001, WO-0002, WO-0003, WO-0004]
prd: docs/superskill/prd/waitlist-mvp.md#8-non-functional-requirements
contract: docs/superskill/contracts/waitlist-mvp.openapi.yaml
owner: superskill-reviewer
---

# WO-0005: End-to-end QA and release readiness

## Goal

Independent evidence that v0.1.0 meets PRD-0001 - functional, accessibility, security and performance - so the user can decide at Gate C.

## Why

PRD-0001 sections 5 and 8. Gate C is a checklist of evidence, not a feeling.

## Contract / Interfaces

### Consumes

- All outputs of WO-0001 to WO-0004 on the release branch, the frozen contract, the PRD.

### Produces

- `.superskill/reports/WO-0005-release-readiness.md` (verdict + evidence)
- Regression tests for any bug found, added to the owning module's suite.

## Acceptance criteria

1. **Given** a real browser against the staging deploy, **when** the full journey runs (land -> sign up -> confirm -> copy referral -> referred signup confirms), **then** every PRD acceptance criterion for US-1 to US-3 passes.
2. **Given** the OpenAPI file, **when** contract tests run against staging, **then** every response validates.
3. **Given** the OWASP Top 10:2025 checklist from `playbooks/backend/security.md`, **then** each item is passed or marked not applicable with a reason.
4. **Given** axe and a keyboard pass, **then** 0 WCAG 2.2 AA violations.
5. **Given** a 5-minute load test at 20 req/s on `createSignup`, **then** p95 < 300 ms and 0 errors other than expected 429s.

## Out of scope

- Fixing bugs in other orders' code beyond a failing regression test - fixes go back to the owning order.

## Definition of Done

- [x] Whole-branch review done (`playbooks/engineering/code-review.md`)
- [x] Evidence for every criterion pasted in the report
- [x] Release readiness checklist complete (`playbooks/pm/delivery.md`)

## Test plan

| Criterion | Test |
|---|---|
| 1 | Playwright e2e on staging (`web/e2e/journey.spec.ts`) |
| 2 | `npm run test:contract -- --base-url $STAGING_URL` |
| 3 | Security checklist walk-through, dependency audit, secret scan |
| 4 | `@axe-core/playwright` + manual keyboard pass |
| 5 | k6 script `load/signup.js` |
