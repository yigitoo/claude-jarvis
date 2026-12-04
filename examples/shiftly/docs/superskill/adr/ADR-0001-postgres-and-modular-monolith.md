---
id: ADR-0001
title: Postgres and a modular monolith
status: accepted
date: 2026-11-07
deciders: PM, user
supersedes: 
superseded_by: 
---

# ADR-0001: Postgres and a modular monolith

## Status

Accepted (2026-11-07)

## Context

Beta scale is 5 cafes and about 150 staff (PRD section 8). One developer plus agents, six
weeks. The swap flow needs transactions and a conditional update for claims (RFC-0001).
The user prefers TypeScript.

| Option | Pros | Cons |
|---|---|---|
| A: TypeScript modular monolith + managed Postgres | One deploy, transactions, boring and well understood | Must keep module boundaries disciplined |
| B: Serverless functions + document database | Scales to zero | Harder transactions; concurrency logic in app code |
| C: Separate services for rota, swaps, notify | Independent deploys | Distributed failure modes for no benefit at this scale |

## Decision

We will build one TypeScript service with internal modules (`rota`, `swaps`, `notify`) on a
single managed PostgreSQL database, with a transactional outbox table for notifications and a
worker process from the same codebase.

## Consequences

- Positive: atomic claims, simple local development, one pipeline.
- Negative / costs accepted: one database is a single point of failure (mitigated by the
  provider's backups and point-in-time recovery); modules share a deploy.
- Revisit trigger: more than 200 cafes, or a module that needs a different scaling profile.
