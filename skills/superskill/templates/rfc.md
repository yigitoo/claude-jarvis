---
id: {{id}}
title: {{title}}
status: draft
author: 
created: {{date}}
prd: 
reviewers: []
---

# {{id}}: {{title}}

<!-- status: draft | in_review | accepted | rejected | superseded -->

## Summary

Two or three sentences: what we will build and how.

## Motivation

Problem and link to the PRD. What happens if we do nothing?

## Goals and non-goals

- Goals: ...
- Non-goals: ...

## Design

### Architecture (C4 context/container level)

Diagram (mermaid) and short description of components and responsibilities.

### Data model

Entities, key fields, relationships, migrations (expand/contract plan).

### API / events

Link to `docs/superskill/contracts/<slug>.openapi.yaml`; list new or changed operations.

### Failure modes and edge cases

What can fail, how it is detected, how the system degrades.

### Security and privacy

AuthN/AuthZ, data classification, threats (OWASP Top 10:2025 categories touched).

### Observability

Logs, metrics, traces, SLOs, alerts.

## Alternatives considered

Each with why it was not chosen.

## Rollout and rollback

Flags, migration order, backfill, how to undo.

## Open questions

- ...

## Decisions

Record resulting ADRs: ADR-xxxx.
