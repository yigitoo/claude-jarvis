---
id: ADR-0005
title: "Phone approvals as the safety valve"
status: accepted
date: 2026-12-04
---

<!-- Architecture Decision Record, Michael Nygard format (Title, Status, Context, Decision, Consequences). -->
<!-- status: accepted | accepted | deprecated | superseded by ADR-xxxx -->
<!-- One decision per ADR. ADRs are immutable once accepted: to change a decision, write a new ADR that supersedes this one and update this status line only. -->

# ADR-0005: Phone approvals as the safety valve

## Status

Accepted on 2026-12-04

## Context

An agent acting on the user's computer while they are away can do irreversible things: push, delete, read secrets, install packages.

## Decision

We will classify every tool call as low, medium or high risk. Low runs automatically. Medium asks, unless the user enables auto-approve in build mode. High always asks and is never remembered. Questions appear as approval cards on the phone; no answer within 10 minutes means deny. The phone can only answer questions; it can never create commands. Actions are defined only on the computer.

## Consequences

Safety without sitting at the terminal, plus an audit trail. Harder: long tasks can stall waiting for an answer, which is mitigated by remembering medium-risk decisions per task. Revisit the classifier as real-world false positives come in.

### Alternatives considered

Fully autonomous execution - unsafe. Approvals in the terminal only - defeats the phone use case.

## Links

- Plan: [docs/PLAN.md](../../PLAN.md)
- Supersedes / superseded by: none
