---
id: {{ID}}
title: "{{TITLE}}"
status: draft
date: {{DATE}}
---

<!-- status: draft | in_review | accepted | rejected | superseded -->
<!-- An RFC proposes a design that needs discussion before building. Decisions that come out of it are recorded as ADRs (templates/adr.md). -->
<!-- Guidance: playbooks/backend/architecture.md, playbooks/backend/api-design.md, playbooks/pm/plan-review.md -->

# {{ID}}: {{TITLE}}

| Field | Value |
|---|---|
| Author | {{ROLE}} |
| Reviewers | <!-- PM, frontend, backend, security as relevant --> |
| PRD | `docs/superskill/prd/{{SLUG}}.md` |
| Related ADRs | <!-- ADR-xxxx --> |

## Summary

<!-- Two or three sentences: what you propose and why. -->

## Context and problem

<!-- What exists today, what forces the change, constraints from the PRD (numbers: load, latency, data size). -->

## Goals and non-goals

- Goals:
- Non-goals:

## Proposal

<!-- The design. Use C4 levels as needed (context, container, component). Diagrams as mermaid. -->

### Architecture

### Data model

<!-- Entities, relationships, indexes, migrations (expand/contract). -->

### API / interfaces

<!-- Endpoints or events; link the contract file. -->

### Failure modes and edge cases

<!-- What happens on timeout, partial failure, retries, duplicates, concurrent updates. -->

### Security and privacy

<!-- AuthN/AuthZ, data exposure, threat notes (OWASP Top 10:2025). -->

### Observability

<!-- Logs, metrics, traces, SLO impact, alerts. -->

## Alternatives considered

| Option | Why not |
|---|---|
| | |

## Rollout plan

<!-- Feature flags, migration order, backfill, rollback. -->

## Testing strategy

<!-- Unit, integration, contract, e2e; how to verify in production. -->

## Cost and effort

<!-- Rough size, infra cost, ongoing maintenance. -->

## Open questions

- [ ] 

## Decision

<!-- Filled when status changes: accepted/rejected, date, by whom, resulting ADR ids. -->
