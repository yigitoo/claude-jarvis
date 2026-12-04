# Retro - learn from the release, change one to three things

Part of `shipping-releases` (step 10). Within a week of a release, or at the end of each L milestone. Blameless: about the system and the process, never about people or agents as culprits.

`node ../superskill/scripts/new.mjs retro "<version>"` -> `docs/superskill/releases/<version>-retro.md` from `../superskill/templates/retro.md`.

## Gather facts before opinions

Run these, paste the numbers, then discuss:

```bash
# Commits and churn in the release window
git log --oneline v1.3.2..v1.4.0 | wc -l
git log --since="2026-11-20" --until="2026-12-04" --shortstat --format="" | \
  awk '/files? changed/ {f+=$1; i+=$4; d+=$6} END {print f" files, +"i" -"d}'
# Most-touched files (hotspots)
git log v1.3.2..v1.4.0 --name-only --format="" | sort | uniq -c | sort -rn | head -10
# Fix commits after release (escaped defects)
git log v1.4.0..HEAD --oneline --grep="^fix"
```

From the ledger (`.superskill/ledger.md`) and board:
- work orders planned vs shipped vs cut,
- fix-loop rounds per work order, parked findings, breaker trips,
- rulings - and which turned out wrong (rework caused),
- Gate C failures and waivers.

From production:
- deploys and rollbacks, time to recover,
- escaped defects (bugs found after release), support tickets,
- DORA metrics if tracked: deployment frequency, change lead time, change fail rate, failed deployment recovery time, deployment rework rate (`operations-sre`). They describe the system; never targets for individuals.

From the product:
- success and guardrail metrics vs PRD targets (`product-metrics`) - or "too early, check on <date>".

## Sections

```markdown
## Outcome
Late-payment rate 41% -> 33% after 2 weeks (target 25% by 2027-02-01: on track / not yet).
Guardrail: spam complaints 0.02% (limit 0.1%).

## Delivery facts
Planned 5 WOs, shipped 5, added 1 (perf index). Fix rounds: 4 total, max 2 (WO-0002).
Rulings: 4, 1 wrong (time-zone default UTC caused 3 early reminders; fixed in 1.4.1).
Deploys 2, rollbacks 0. Escaped defects 1.

## What worked
- Pre-flight scan caught the dueReminder signature mismatch before any code.

## What hurt
- Time-zone handling was not in Review Focus; the PRD said "freelancer's time zone" but no
  criterion covered a missing time zone.

## Shortcut debt
- Reminder schedule is hard-coded; custom schedules will need a migration. Cost now: ~1 WO.

## Actions (max 3)
| Action | Owner | Due |
|---|---|---|
| Add "missing/invalid user data" to the Review Focus checklist in writing-plans use | PM | 2026-12-11 |
| Add time-zone fixture to the test factory | BE | 2026-12-11 |
```

## Rules

- **At most three actions**, each with an owner and a date, added to the backlog (`prioritizing-work`). Ten actions means none get done.
- Each action changes the system: a checklist line, a test fixture, a template field, an alert. "Be more careful" is not an action.
- Check last retro's actions first: done, not done (why), or dropped (say so).
- A ruling that turned out wrong is data about where plans are thin, not a failure of whoever made it.
- Write durable lessons where future work will see them: the plan template, a skill's checklist, an ADR - or in Jarvis mode, a brain page via `brain_put` (`jarvis-mode`).
