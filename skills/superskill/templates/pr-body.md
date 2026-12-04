---
title: {{title}}
work_orders: []
prd: 
---

## Summary

What this PR does and why, in 2-4 sentences.

**Work orders:** WO-xxxx, **PRD:** docs/superskill/prd/<slug>.md, **Contract:** docs/superskill/contracts/<slug>.openapi.yaml

## Changes

- ...

## Check record

Every row is a command run on this branch's final commit, not a claim.

| Check | Command | Result |
|---|---|---|
| Tests | `npm test` | e.g. 128 passed, 0 failed |
| Lint / typecheck | `npm run lint && npm run typecheck` | clean |
| Review panel | correctness, security, data, perf, UX/a11y | verdicts + fixes |
| Accessibility | axe / keyboard pass | 0 violations |
| Security | dependency audit, authz tests | ... |
| Performance | Lighthouse / bench | LCP x s, INP x ms, CLS x |
| Docs | README / changelog / API docs updated | yes / n.a. |

## Risk and rollback

- Risk level: low / medium / high - why
- Rollback: revert this PR / disable flag `<name>` / migration down step

## Screenshots / recordings

Before | After
