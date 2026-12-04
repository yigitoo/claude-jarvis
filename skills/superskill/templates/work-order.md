---
id: {{ID}}
title: "{{TITLE}}"
role: {{ROLE}}
status: todo
priority: P1
size: S
depends_on: []
prd: docs/superskill/prd/{{SLUG}}.md
contract: docs/superskill/contracts/{{SLUG}}.openapi.yaml
owner: unassigned
---

<!--
Frontmatter values:
  role:       frontend | backend | marketing | qa
  status:     todo | in_progress | in_review | done | blocked
  priority:   P0 | P1 | P2 | P3
  size:       XS | S | M | L   (an L work order should usually be split)
  depends_on: YAML flow list of work-order ids, e.g. [] or [WO-0001, WO-0003]
  prd:        path#section of the PRD this serves
  contract:   path to the frozen contract (OpenAPI, event schema, or copy deck); "none" if not applicable
  owner:      agent or person executing it
Guidance: writing-plans. The executor follows the discipline contract in references/operating-model.md and reports with templates/report.md.
-->

# {{ID}}: {{TITLE}}

## Goal

<!-- One sentence: the user-visible outcome when this is done. -->

## Why

<!-- Link to the PRD section/story (e.g. US-2) and the reason it matters. -->

## Contract / Interfaces

### Consumes

<!-- Exact things this work relies on: endpoints (GET /v1/projects), types, events, copy keys (copy-deck: home.hero.*), env vars, outputs of depends_on work orders. -->
- 

### Produces

<!-- Exact things this work creates for others: endpoints, exported types/functions, components, events, files, copy keys. Others will build against these - be precise. -->
- 

## Files

<!-- Expected files to create or modify (paths). Not a hard limit, but touching others needs a reason in the report. -->
- Create: 
- Modify: 
- Test: 

## Acceptance criteria

<!-- Testable, in Given/When/Then. Include error and edge cases. Each maps to at least one test. -->
1. **Given** <!-- context -->, **when** <!-- action -->, **then** <!-- observable result -->.
2. **Given** ..., **when** ..., **then** ...

## Out of scope

<!-- What NOT to do here, even if tempting. Note it as a follow-up in the report instead. -->
- 

## Definition of Done

- [ ] All acceptance criteria met and covered by tests written first (test-driven-development)
- [ ] Contract honored exactly (no unapproved changes to Produces)
- [ ] Lint, typecheck and full relevant test suite pass - output pasted in the report
- [ ] No new warnings or console errors; no secrets committed
- [ ] Accessibility / performance / security checks for this role done (see the role's skills)
- [ ] Docs, changelog or copy deck updated if behavior changed
- [ ] Report written with status, files changed, evidence (templates/report.md)

## Test plan

<!-- Which tests prove each criterion: unit / integration / contract / e2e / manual steps. Commands to run. -->

| Criterion | Test (type, file or command) |
|---|---|
| 1 | |
| 2 | |

## Notes

<!-- Hints, gotchas, links to ADRs, rulings that apply. -->
