---
id: {{id}}
title: {{title}}
role: {{role}}
status: todo
priority: P2
size: S
depends_on: []
prd: 
contract: 
created: {{date}}
---

# {{id}} - {{title}}

<!-- status: todo | in_progress | review | done | blocked
     role: frontend | backend | marketing | qa
     priority: P0 (drop everything) .. P3 (nice to have)
     size: XS | S | M | L  (an L work order should usually be split) -->

## Goal

One sentence: the user-visible outcome when this is done.

## Why

Link to the PRD section (and story) this serves: `docs/superskill/prd/<slug>.md#...`

## Contract and interfaces

**Consumes** (must exist and is frozen before starting):
- e.g. `GET /v1/projects` in `docs/superskill/contracts/<slug>.openapi.yaml`
- e.g. copy keys `home.hero.*` in `docs/superskill/marketing/copy-deck-<slug>.md`

**Produces** (others depend on these exact names):
- e.g. `src/features/projects/ProjectList.tsx`, event `project_created`

## Acceptance criteria

- **Given** ..., **when** ..., **then** ...
- **Given** ..., **when** ..., **then** ...
- Error/empty/loading states: **given** ..., **when** ..., **then** ...

## Out of scope

- Things that look related but are NOT part of this order (write them as follow-ups).

## Definition of Done

- [ ] All acceptance criteria covered by tests that failed first (TDD)
- [ ] Lint, typecheck and full test suite pass (output pasted in the report)
- [ ] Discipline checklist passed (a11y/perf for frontend, security for backend, claims/sources for marketing)
- [ ] No changes outside the files/interfaces above without a PM ruling
- [ ] Report filed with status DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT

## Test plan

- Unit: ...
- Integration / contract: ...
- E2E / manual QA: ...

## Notes for the implementer

Context, gotchas, files to read first, decisions already made (with ruling IDs).
