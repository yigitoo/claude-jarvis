---
id: {{ID}}
title: "{{TITLE}}"
status: draft
date: {{DATE}}
---

<!-- status: draft | in_review | approved | superseded. Gate A = user approves this document. -->
<!-- Guidance: playbooks/pm/prd.md and playbooks/pm/metrics.md. Delete comments when filling in. -->

# {{ID}}: {{TITLE}}

| Field | Value |
|---|---|
| Owner | PM |
| Size | <!-- M or L --> |
| Brief | `docs/superskill/brief.md` |
| Positioning | `docs/superskill/marketing/positioning.md` |
| Contract | `docs/superskill/contracts/{{SLUG}}.openapi.yaml` <!-- after Gate B --> |

## 1. Problem

<!-- Who has the problem, what it costs them today, evidence (quotes, data, tickets). -->

## 2. Goals

<!-- Outcomes, not features. Each measurable. -->
1. 

## 3. Non-goals

<!-- Explicitly out of scope for this release, to prevent scope creep. -->
- 

## 4. Users and jobs

<!-- Primary user / ICP and the Job To Be Done: "When [situation], I want to [motivation], so I can [outcome]." -->

## 5. User stories and acceptance criteria

<!-- One subsection per story. Priority: P0 (must ship) | P1 | P2. Acceptance in Given/When/Then, testable. -->

### US-1: <!-- As a [user], I want [capability] so that [benefit] --> (P0)

- **Given** <!-- context -->, **when** <!-- action -->, **then** <!-- observable result -->.
- **Given** ..., **when** ..., **then** ... <!-- error / edge case -->

## 6. UX notes

<!-- Key flows, screens, states (empty, loading, error, success), accessibility (WCAG 2.2 AA), links to mockups. -->

## 7. Functional requirements

<!-- Behavior not obvious from the stories: rules, limits, permissions, data retention. -->

## 8. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | <!-- e.g. p95 API < 300 ms; Core Web Vitals "good" at p75 --> |
| Availability | <!-- SLO --> |
| Security / privacy | <!-- authz model, PII handling, compliance --> |
| Accessibility | WCAG 2.2 AA |
| i18n | <!-- locales --> |

## 9. Metrics

<!-- Primary success metric, target, timeframe; guardrails; events required (see playbooks/marketing/growth.md tracking plan). -->

| Metric | Baseline | Target | Event(s) |
|---|---|---|---|
| | | | |

## 10. Go-to-market

<!-- Launch tier (T1/T2/T3), positioning delta, copy deck needed?, pricing impact. -->

## 11. Dependencies and risks

| Risk / dependency | Likelihood | Impact | Mitigation |
|---|---|---|---|
| | | | |

## 12. Milestones

<!-- Rough sequence; detailed plan lives in work orders. -->

## 13. Open questions

- [ ] 

## Changelog

| Date | Change | By |
|---|---|---|
| {{DATE}} | Created | PM |
