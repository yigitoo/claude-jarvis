---
id: ADR-0006
title: "npm workspaces monorepo with frozen zod protocol"
status: accepted
date: 2026-12-04
---

<!-- Architecture Decision Record, Michael Nygard format (Title, Status, Context, Decision, Consequences). -->
<!-- status: accepted | accepted | deprecated | superseded by ADR-xxxx -->
<!-- One decision per ADR. ADRs are immutable once accepted: to change a decision, write a new ADR that supersedes this one and update this status line only. -->

# ADR-0006: npm workspaces monorepo with frozen zod protocol

## Status

Accepted on 2026-12-04

## Context

The app, the daemon and the desktop shell are built in parallel, sometimes by different agents, and must agree on every request, response and event.

## Decision

We will keep one npm-workspaces monorepo. `packages/protocol` holds zod schemas, inferred types and the routes table, and it is the single source of truth. It is frozen: changes are additive only. The app and daemon import from it and never redefine wire shapes.

## Consequences

Contract drift is impossible at compile time, shared CI, and one PR per feature across the stack. Harder: protocol mistakes stay forever, because they can only be deprecated additively. Revisit with a v2 protocol only for breaking needs.

### Alternatives considered

Separate repositories - version skew. OpenAPI codegen - a heavier toolchain for little gain over zod.

## Links

- Plan: [docs/PLAN.md](../../PLAN.md)
- Supersedes / superseded by: none
