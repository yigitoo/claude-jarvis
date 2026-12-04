---
id: ADR-0004
title: "Agent adapters for assistant-agnostic execution"
status: accepted
date: 2026-12-04
---

<!-- Architecture Decision Record, Michael Nygard format (Title, Status, Context, Decision, Consequences). -->
<!-- status: accepted | accepted | deprecated | superseded by ADR-xxxx -->
<!-- One decision per ADR. ADRs are immutable once accepted: to change a decision, write a new ADR that supersedes this one and update this status line only. -->

# ADR-0004: Agent adapters for assistant-agnostic execution

## Status

Accepted on 2026-12-04

## Context

Users run different coding agents (Claude Code, Codex, Gemini CLI, OpenCode) and switch between them. Jarvis must not lock them in.

## Decision

We will run each agent through an adapter behind one interface, registered in a registry. Claude Code uses the Agent SDK with canUseTool approvals and hooks. The CLI agents run headless and sandboxed. The brain is exposed to every agent over `jarvis mcp`.

## Consequences

Adding an agent is one adapter file plus tests. Approvals are strongest on Claude Code, where every tool call is gated. CLI adapters depend on vendor flags that can change, so `jarvis doctor` reports versions. Revisit if a common agent protocol stabilises.

### Alternatives considered

Claude Code only - simpler, but contradicts the assistant-agnostic goal.

## Links

- Plan: [docs/PLAN.md](../../PLAN.md)
- Supersedes / superseded by: none
