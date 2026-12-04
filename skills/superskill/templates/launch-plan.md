---
id: {{ID}}
title: "{{TITLE}}"
status: draft
date: {{DATE}}
tier: T2
launch_date: YYYY-MM-DD
---

<!-- tier: T1 (major) | T2 (notable) | T3 (minor). status: draft | approved | live | done.
Guidance: playbooks/marketing/launch.md. Publishing, emailing and spending need explicit user approval. -->

# Launch plan: {{TITLE}}

| Field | Value |
|---|---|
| Owner | Marketing (PM approves) |
| PRD | `docs/superskill/prd/{{SLUG}}.md` |
| Positioning | `docs/superskill/marketing/positioning.md` |
| Copy deck | `docs/superskill/marketing/copy-deck-{{SLUG}}.md` |
| Release notes | `docs/superskill/releases/` |
| Gate C passed | <!-- date, link to evidence --> |
| User approval to publish | <!-- date, what was approved --> |

## Goal and success metrics

| Metric | Target (day 1 / week 1) | Source (event / UTM) |
|---|---|---|
| Signups | | `signup_completed` |
| Activation rate | | |
| <!-- channel-specific --> | | |

## Story

- One-liner: 
- Why now / why us: 
- What's new: 
- Who it's for: 
- Proof: 
- The ask: 

## Assets

| Asset | Owner | Status | Link |
|---|---|---|---|
| Demo video / GIF | | | |
| Screenshots | | | |
| OG image (1200x630) | | | |
| Launch page / blog post | | | |
| Press kit | | | |

## Channels

| Channel | Post / asset | Owner | Time (with TZ) | UTM | Status |
|---|---|---|---|---|---|
| Product Hunt | Listing + first comment | | | `utm_source=producthunt&utm_medium=referral&utm_campaign=` | |
| Hacker News (Show HN) | Title + maker comment | | | | |
| X | Thread | | | | |
| LinkedIn | Post | | | | |
| Communities | <!-- name + rules checked --> | | | | |
| Email | Waitlist / users | | | | |
| Press / creators | Pitch list | | | | |
| Owned | Blog, changelog, in-app | | | | |

## T-minus checklist

- [ ] T-14: assets, copy deck, channel drafts ready
- [ ] T-7: Gate C passed; prod smoke test as a new user; analytics verified end-to-end
- [ ] T-7: capacity, rate limits, status page, rollback / feature flags ready
- [ ] T-3: support FAQ and canned replies; comment/support rota
- [ ] T-1: user approval to publish recorded; final link check with UTMs

## Day-of runbook

| Time | Action | Owner | Done |
|---|---|---|---|
| | Final prod check | | [ ] |
| | Publish <!-- channel --> | | [ ] |

## Risks and contingencies

| Risk | Signal | Response |
|---|---|---|
| Signup / core flow breaks under load | Error rate, latency alerts | Flag off / scale / status page |

## Results

<!-- Filled after launch: numbers vs targets per channel, top feedback themes, bugs. Then write a retro (templates/retro.md). -->
