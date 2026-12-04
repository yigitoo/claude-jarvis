---
title: "{{TITLE}}"
date: {{DATE}}
plan: docs/superskill/prd/{{SLUG}}.plan.md
---

<!-- Orchestration ledger. Lives at .superskill/ledger.md (git-ignored). The PM/controller updates it after EVERY
dispatch, report, review verdict and ruling, so a fresh context can resume from this file alone.
Guidance: playbooks/pm/orchestration.md. -->

# Ledger: {{TITLE}}

## Compaction recovery - read this first

If context was lost or compacted:
1. Read this file top to bottom.
2. Re-read the plan and contract linked below (not from memory).
3. Run `node <skill-dir>/scripts/board.mjs` to see current work-order statuses and what is ready.
4. Check **Current focus** and the last entries of each log, then continue from **Next action**.
5. Do not redo work marked done; do not trust an "in progress" entry without checking the branch/diff.

## Plan

| Item | Link |
|---|---|
| Brief | `docs/superskill/brief.md` |
| PRD | `docs/superskill/prd/{{SLUG}}.md` |
| Contract | `docs/superskill/contracts/{{SLUG}}.openapi.yaml` |
| Copy deck | `docs/superskill/marketing/copy-deck-{{SLUG}}.md` |
| Branch / worktree | <!-- --> |
| Base commit | <!-- sha at start --> |

Gates: A (PRD) <!-- approved YYYY-MM-DD --> | B (contract) <!-- frozen YYYY-MM-DD --> | C (release) <!-- pending -->

## Current focus

- Now: <!-- WO-xxxx being implemented / reviewed -->
- Next action: <!-- exact next step -->
- Waiting on: <!-- user decision, external, nothing -->

## Work orders

| ID | Title | Role | Status | Depends on | Agent / owner | Review loops | Last update |
|---|---|---|---|---|---|---|---|
| WO-0001 | | backend | todo | [] | | 0/3 | |

<!-- Status values mirror work-order frontmatter: todo | in_progress | in_review | done | blocked.
Review loops: fix iterations used / cap. At the cap, stop the loop and escalate (re-plan, split, or ask the user). -->

## Review loop counters

| WO | Loop | Reviewer verdict | Issues (critical / important / minor) | Action |
|---|---|---|---|---|
| | 1 | | | |

## Rulings log

<!-- Format: Ruling: what - why - cost if wrong. Number them; reference from reports and status updates. -->

| # | Date | Ruling | Why | Cost if wrong | Affects |
|---|---|---|---|---|---|
| R1 | | | | | |

## Escalations / stop conditions

<!-- Irreversible, security-sensitive, publishing/spending, or broken-plan items raised to the user, and their answers. -->

| Date | Question | Answer | Resolved |
|---|---|---|---|
| | | | |

## Event log

<!-- Append-only, newest last. One line per event: dispatch, report status, review verdict, merge, test run. -->
- {{DATE}} - Ledger created.

## Compaction notes

<!-- Short summaries written before/after a compaction: state, decisions in flight, anything not yet in the tables above. -->
