<!-- PR description. Title in Conventional Commits style: type(scope): summary  e.g. feat(projects): add cursor pagination
Guidance: playbooks/engineering/git-workflow.md, playbooks/engineering/code-review.md, playbooks/pm/delivery.md.
The check record is the PR's evidence receipt: only list checks actually run on the final commit, with real results. -->

## Summary

<!-- What changed and why, in 2-4 sentences. -->

## Links

- Work order(s): <!-- {{ID}} -->
- PRD: <!-- docs/superskill/prd/{{SLUG}}.md -->
- Contract / ADR: <!-- -->

## Changes

- <!-- Grouped by area: backend, frontend, marketing, infra, docs -->

## Acceptance criteria

| # | Criterion | Verified by |
|---|---|---|
| 1 | | |

## Check record

| Check | Command | Result | When |
|---|---|---|---|
| Lint | `<command>` | pass / fail (details) | <!-- YYYY-MM-DD HH:MM, commit sha --> |
| Typecheck | `<command>` | | |
| Unit + integration tests | `<command>` | <!-- e.g. 142 passed, 0 failed --> | |
| Contract tests | `<command>` | | |
| E2E | `<command>` | | |
| Accessibility | `<command>` | | |
| Security / dependency audit | `<command>` | | |
| Build | `<command>` | | |
| Review panel | <!-- reviewers / lenses --> | <!-- approved, N auto-fixed, N asked --> | |

## Screenshots / recordings

<!-- UI changes: before / after, mobile + desktop. -->

## Risk and rollout

- Risk level: <!-- low | medium | high, and why -->
- Migrations: <!-- none | expand/contract steps -->
- Feature flag: <!-- name, default -->
- Rollback: <!-- how -->

## Follow-ups

- <!-- Out-of-scope items noticed, with ticket/WO ids -->

## Reviewer notes

<!-- Where to look first, known concerns, decisions that need a second opinion. -->
