---
id: ADR-0001
title: "PWA before native app"
status: accepted
date: 2026-12-04
---

<!-- Architecture Decision Record, Michael Nygard format (Title, Status, Context, Decision, Consequences). -->
<!-- status: accepted | accepted | deprecated | superseded by ADR-xxxx -->
<!-- One decision per ADR. ADRs are immutable once accepted: to change a decision, write a new ADR that supersedes this one and update this status line only. -->

# ADR-0001: PWA before native app

## Status

Accepted on 2026-12-04

## Context

Jarvis must reach the user's phone quickly, from one TypeScript codebase that also runs on desktop browsers and inside the Mac shell. App store review and native builds would slow every iteration. The microphone and installability need HTTPS, which Tailscale serve provides.

## Decision

We will ship the phone client as an installable PWA (Vite + React 19 + Tailwind v4) and wrap the same web app in a Tauri v2 shell for macOS. A native Expo app is deferred to milestone M4.

## Consequences

One UI codebase for phone, desktop browser and Mac. No app store gate. Harder: iOS PWA limits (Web Push only for home-screen apps on 16.4+, no background execution), and WKWebView has no Web Speech API, so voice falls back to text in the Mac shell. Revisit when share sheet, widgets or reliable push become must-haves.

### Alternatives considered

Native Expo first - slower to iterate, two codebases with the desktop. Responsive website only - no install, no home-screen push.

## Links

- Plan: [docs/PLAN.md](../../PLAN.md)
- Supersedes / superseded by: none
