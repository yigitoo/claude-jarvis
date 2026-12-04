# CEO / scope lens

Part of `plan-review`. Always runs, always first. The question: does this plan deliver the PRD's goal for the user - not just its features - and is its scope right?

## Inputs

Brief (premises, riskiest assumptions), PRD (goals, non-goals, anti-goals, metrics), plan header and work-order index. Read the code only where "what already exists" needs checking.

## Steps

### 1. Premise check

Re-read the brief's premises. For each: still true after the design phase? Name any the contract or architecture disproved ("we assumed Stripe webhooks; the user's account uses invoicing via another provider").

Then state:
- the real problem in one line,
- the target outcome (from the PRD goal),
- the do-nothing cost,
- whether the plan solves the pain directly or only a proxy of it.

### 2. What already exists

Map each sub-problem to existing code, libraries or services:

| Sub-problem | Existing | Plan reuses it? | If rebuilt, why |
|---|---|---|---|
| Send email | `src/mail/mailer.ts` enqueue + templates | yes | - |
| Schedule daily job | `src/jobs/cron.ts` | no - plan adds node-cron | **finding**: reuse cron.ts |
| Payment status | Stripe webhook handler for subscriptions | partly | extend, do not duplicate |

Rebuilding a solved piece is a finding. For any rebuild the plan keeps, write why refactoring the existing path is worse.

### 3. Dream state

```
CURRENT STATE                THIS PLAN                       12-MONTH IDEAL
Manual Friday chasing  --->  Automatic reminders, stop on  -> Cash-flow view: who pays late,
                             payment                          predicted payment dates
```

Does the plan move toward the ideal or into a dead end? A plan that hard-codes something the ideal needs to vary (reminder schedule baked into SQL) is a trajectory finding, even if fine for now.

### 4. Posture

Pick one and say which:

| Posture | When | What you propose |
|---|---|---|
| Expansion | The plan is too timid; a 10x version costs about 2x | The bigger version, with effort and risk |
| Selective expansion | Scope is right, but 1-3 additions are cheap and high-value | Each addition with effort, risk, and what it displaces |
| Hold | Scope is right | Harden it: errors, edges, observability |
| Reduction | Scope exceeds what the riskiest assumption needs | The minimum core that still tests it |

Most plans are Hold. Expansion needs evidence (users asking, a competitor gap, a cheap platform win), not enthusiasm.

### 5. Completeness is coverage

Prefer the option that covers the whole requirement - tests, edge cases, error paths - over a 90% shortcut. At equal coverage choose the smaller diff. No code beyond accepted scope.

### 6. Temporal walk (L work)

Imagine the implementer's day:

```
HOUR 1   foundations   - what must they know that the plan does not say?
HOUR 2-3 core logic    - which ambiguity will they hit first?
HOUR 4-5 integration   - what will surprise them?
HOUR 6+  polish/tests  - what will they wish had been planned?
```

Each answer is either already in a work order, or becomes a mechanical fix to one.

### 7. Not in scope

List what was considered and deferred, one line each with why:

```
- Custom reminder schedules - no user asked; hard-coded offsets test the premise
- SMS - deliverability and cost unknown; PRD non-goal
```

## Classifying CEO findings

- A premise the design disproved -> **user challenge**.
- Any scope addition or cut -> **user challenge**, with recommendation, effort and cost if wrong.
- Reusing existing code instead of new -> usually **mechanical**.
- Trajectory concerns that do not change this release -> **taste**, noted in the brief.

## Output

Posture; premise check; existing-leverage table; dream-state line; not-in-scope list; decision-log rows. Hand the updated plan to the next lens.

## Red flags

- "This is fine" with no posture named.
- An expansion proposed without evidence.
- A scope change applied rather than surfaced.
- No row for "what already exists" (you did not look).
