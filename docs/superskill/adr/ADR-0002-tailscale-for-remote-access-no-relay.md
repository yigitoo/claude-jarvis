---
id: ADR-0002
title: "Tailscale for remote access, no relay"
status: accepted
date: 2026-12-04
---

<!-- Architecture Decision Record, Michael Nygard format (Title, Status, Context, Decision, Consequences). -->
<!-- status: accepted | accepted | deprecated | superseded by ADR-xxxx -->
<!-- One decision per ADR. ADRs are immutable once accepted: to change a decision, write a new ADR that supersedes this one and update this status line only. -->

# ADR-0002: Tailscale for remote access, no relay

## Status

Accepted on 2026-12-04

## Context

The phone must reach a daemon on the user's computer from anywhere, without exposing a public port or running a relay that would see task content.

## Decision

We will bind the daemon to 127.0.0.1:7777 and expose it only through `tailscale serve --bg 7777` (valid HTTPS on the tailnet). Plain same-network access is opt-in with `jarvis start --lan`; it uses HTTP, prints a warning, and still requires a device token. There is no Jarvis relay server.

## Consequences

No public attack surface, no infrastructure to run, end-to-end WireGuard encryption, and valid certificates for the PWA. Harder: users must install Tailscale on both devices. Revisit if non-technical users become a target segment.

### Alternatives considered

Hosted relay - sees all traffic, costs money to run. Port forwarding - public exposure. ngrok-style tunnels - third-party trust and public URLs.

## Links

- Plan: [docs/PLAN.md](../../PLAN.md)
- Supersedes / superseded by: none
