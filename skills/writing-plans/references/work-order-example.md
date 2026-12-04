# Worked work order - complete, no placeholders

Part of `writing-plans` (step 5). This is the bar: a fresh implementer can execute it without asking anything, and a reviewer can check it against the acceptance criteria line by line.

File: `docs/superskill/work-orders/WO-0001-reminder-schedule-rules.md`

````markdown
---
id: WO-0001
title: "Reminder schedule rules"
role: backend
status: todo
priority: P1
size: S
depends_on: []
prd: docs/superskill/prd/invoice-reminders.md#fr-2-reminder-schedule
contract: none
owner: unassigned
---

# WO-0001: Reminder schedule rules

## Goal
Given an invoice's due date, today's date and how many reminders were sent, the system
knows which reminder (if any) is due today.

## Why
PRD FR-2 (reminders at +3/+7/+14 days) and anti-goal "no reminder floods". WO-0002 (daily job)
consumes this function.

## Contract / Interfaces
### Consumes
- Nothing.
### Produces
- `REMINDER_OFFSETS_DAYS: readonly [3, 7, 14]`
- `type ReminderNumber = 1 | 2 | 3`
- `dueReminder(input: { dueDate: string; today: string; remindersSent: number }): ReminderNumber | null`
  - `dueDate`, `today`: calendar dates `YYYY-MM-DD` already converted to the freelancer's time zone by the caller.
  - Throws `RangeError` for a malformed or impossible date.
  - Catch-up rule: if several reminders became due while the job was not running, return only the latest one.

## Files
- Create: `src/reminders/schedule.ts`
- Test:   `src/reminders/schedule.test.ts`

## Acceptance criteria
1. Given due date 2026-12-01 and today 2026-12-03, when asked, then no reminder is due.
2. Given due date 2026-12-01, today 2026-12-04 and 0 sent, then reminder 1 is due.
3. Given due date 2026-12-01, today 2026-12-04 and 1 sent, then no reminder is due.
4. Given due date 2026-12-01, today 2026-12-09 and 1 sent, then reminder 2 is due.
5. Given due date 2026-12-01, today 2026-12-21 and 0 sent, then only reminder 3 is due (catch-up).
6. Given due date 2026-03-27 and today 2026-03-30 (EU DST change on 2026-03-29), then reminder 1 is due.
7. Given due date 2026-02-30, then a RangeError is thrown.

## Steps
- [ ] **Step 1: Write the failing tests** - create `src/reminders/schedule.test.ts`:

```ts
import { describe, expect, test } from "vitest"
import { dueReminder } from "./schedule"

const at = (dueDate: string, today: string, remindersSent = 0) =>
  dueReminder({ dueDate, today, remindersSent })

describe("dueReminder", () => {
  test("not overdue enough: no reminder", () => {
    expect(at("2026-12-01", "2026-12-03")).toBeNull()
  })
  test("day 3 with none sent: reminder 1", () => {
    expect(at("2026-12-01", "2026-12-04")).toBe(1)
  })
  test("day 3 with reminder 1 already sent: nothing", () => {
    expect(at("2026-12-01", "2026-12-04", 1)).toBeNull()
  })
  test("day 8 with one sent: reminder 2", () => {
    expect(at("2026-12-01", "2026-12-09", 1)).toBe(2)
  })
  test("catch-up after a gap sends only the latest reminder", () => {
    expect(at("2026-12-01", "2026-12-21", 0)).toBe(3)
  })
  test("offset counts calendar days across DST", () => {
    expect(at("2026-03-27", "2026-03-30")).toBe(1)
  })
  test("impossible date throws RangeError", () => {
    expect(() => at("2026-02-30", "2026-03-01")).toThrow(RangeError)
  })
})
```

- [ ] **Step 2: Run and watch it fail**
  Run: `npx vitest run src/reminders/schedule.test.ts`
  Expected: FAIL - `Failed to resolve import "./schedule"` (module does not exist yet).

- [ ] **Step 3: Implement** - create `src/reminders/schedule.ts`:

```ts
export const REMINDER_OFFSETS_DAYS = [3, 7, 14] as const
export type ReminderNumber = 1 | 2 | 3

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MS_PER_DAY = 86_400_000

/** Calendar date -> whole day number. UTC arithmetic, so DST never shifts the count. */
function toDayNumber(isoDate: string): number {
  if (!DATE_RE.test(isoDate)) throw new RangeError(`Invalid calendar date: ${isoDate}`)
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number]
  const ms = Date.UTC(y, m - 1, d)
  const back = new Date(ms)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) {
    throw new RangeError(`Invalid calendar date: ${isoDate}`)
  }
  return ms / MS_PER_DAY
}

export function dueReminder(input: {
  dueDate: string
  today: string
  remindersSent: number
}): ReminderNumber | null {
  const daysOverdue = toDayNumber(input.today) - toDayNumber(input.dueDate)
  const due = REMINDER_OFFSETS_DAYS.filter((offset) => daysOverdue >= offset).length
  if (due === 0 || input.remindersSent >= due) return null
  return due as ReminderNumber
}
```

- [ ] **Step 4: Run and watch it pass**
  Run: `npx vitest run src/reminders/schedule.test.ts`
  Expected: PASS - 7 tests passed.

- [ ] **Step 5: Full checks**
  Run: `npm run typecheck && npm run lint && npx vitest run`
  Expected: no type or lint errors; all suites pass; no new warnings.

- [ ] **Step 6: Commit**
  `git add src/reminders/schedule.ts src/reminders/schedule.test.ts`
  `git commit -m "feat(reminders): add reminder schedule rules"`

## Out of scope
Time-zone conversion (caller's job, WO-0002). Sending anything. Paid-invoice checks (WO-0002).

## Definition of Done
- [ ] All 7 acceptance criteria pass as tests written first
- [ ] Typecheck, lint, full suite pass - output pasted in the report
- [ ] Report at .superskill/reports/WO-0001.md with status DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT

## Test plan
| Criterion | Test |
|---|---|
| 1-7 | unit, `src/reminders/schedule.test.ts`, one test each (names above) |
````

## Why this passes the bar

- **Exact files** and **exact signatures** - WO-0002 can consume `dueReminder` without reading this code.
- **The test is complete** and its names are the acceptance criteria.
- **Expected output** for every command, including the failure message in step 2.
- **The algorithm is written out**, because the signature and tests do not determine the catch-up rule and the DST-safe arithmetic on their own.
- **Out of scope** names the tempting neighbors and where they live.

## The same work order, done badly

```markdown
## Steps
- [ ] Add schedule logic for reminders (3/7/14 days)
- [ ] Handle edge cases
- [ ] Add tests
- [ ] Make sure everything works
```

Four steps, zero decisions: no file, no signature, no catch-up rule, no time-zone contract, no command, no expected output. Two implementers would ship two different behaviors, and the reviewer could not reject either.
