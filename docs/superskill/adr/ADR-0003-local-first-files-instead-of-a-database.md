---
id: ADR-0003
title: "Local-first files instead of a database"
status: accepted
date: 2026-12-04
---

<!-- Architecture Decision Record, Michael Nygard format (Title, Status, Context, Decision, Consequences). -->
<!-- status: accepted | accepted | deprecated | superseded by ADR-xxxx -->
<!-- One decision per ADR. ADRs are immutable once accepted: to change a decision, write a new ADR that supersedes this one and update this status line only. -->

# ADR-0003: Local-first files instead of a database

## Status

Accepted on 2026-12-04

## Context

Tasks, devices, the brain and artifacts belong to one user on one computer. They must be inspectable, greppable, and readable by any assistant.

## Decision

We will store state as local files under ~/.jarvis: JSON for devices and config (token hashes only), JSONL for the audit log, and Markdown with frontmatter and [[wikilinks]] for the brain. There is no database server.

## Consequences

Zero setup, plain-text portability, easy backups, and any MCP client or human can read the brain. Harder: no multi-process transactions, so the daemon is the single writer, and search is a linear scan, which is fine at personal scale. Revisit at tens of thousands of brain pages or multi-user use.

### Alternatives considered

SQLite - good fit, but opaque to assistants that read Markdown. Postgres - an operational burden for a personal tool.

## Links

- Plan: [docs/PLAN.md](../../PLAN.md)
- Supersedes / superseded by: none
