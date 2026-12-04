# Design lens (UI only)

Part of `plan-review`. Runs when the plan has any user interface. It does not choose the visual style - `ui-taste` does that. It checks that the plan has made every design decision an implementer would otherwise improvise.

## Inputs

PRD stories and UX notes, mockups if any, the frontend work orders, the copy deck (`copywriting`) if there is one, the existing design system or tokens in the codebase.

## Scoring

Rate the plan 0-10 on each dimension. For anything below 8, write what a 10 looks like *for this product*, then fix the plan toward it (usually by adding states, steps or acceptance criteria to a work order).

| Dimension | A 10 means | Typical fix |
|---|---|---|
| Information hierarchy | One primary action per screen; the user always knows where they are and what to do next | Name the primary action per screen in the work order |
| States | Empty, loading, error, partial, success, offline - each designed, not defaulted | Add a state table to the FE work order |
| Flows | Every PRD story is a complete path; back, cancel, retry and double-submit handled | Add Given/When/Then for cancel and retry |
| Responsive | Breakpoints and touch targets planned, not discovered | State the breakpoints; touch targets at least 24x24 CSS px (WCAG 2.2 AA target size minimum), 44x44 preferred |
| Accessibility | WCAG 2.2 AA: keyboard path, focus order and visibility, labels, contrast, reduced motion | Add keyboard-path acceptance criteria and an axe check to DoD |
| Consistency | Uses existing tokens and components; any new component is justified | Point to the existing component by path |
| Copy | A copy deck key exists for every string; error messages say what to do next | Add keys; rewrite "Error occurred" into an instruction |

Report: `Design: hierarchy 9, states 6 -> 9, flows 7 -> 9, responsive 8, a11y 6 -> 9, consistency 9, copy 5 -> 8 (avg 8.7 after fixes)`.

## State table (add to every FE work order with a data view)

| State | Trigger | What the user sees | Primary action |
|---|---|---|---|
| Empty | No reminders yet | "No reminders sent yet. The first goes out 3 days after the due date." | none |
| Loading | Fetching history | Skeleton rows (no spinner for < 300 ms) | none |
| Error | API 5xx / network | "Couldn't load reminders. Retry" | Retry |
| Partial | Some reminders failed to send | Row marked "Not delivered - check client email" | Edit client |
| Success | History loaded | List, newest first, max 3 | "Mark as paid" |
| Offline | No network | Last known data + "Offline" badge | none |

## Flow checks

For each PRD story, walk the path and answer: what happens on back, cancel, refresh, double-click, slow network, session expiry, and a second tab? Each unhandled answer is a finding; most are mechanical (add a criterion).

## Interaction edge cases

| Interaction | Edge case | Handled? | How |
|---|---|---|---|
| "Mark as paid" | Double click | must be | Disable on first click; endpoint idempotent |
| "Mark as paid" | Invoice paid via Stripe meanwhile | must be | 409 problem+json -> refresh state, toast "Already paid" |
| History list | 0 / 1 / 100 items | must be | Empty state; cap at 3 + "Show all" |

## Taste vs mechanical

- Missing states, missing keyboard path, missing copy keys -> **mechanical**.
- Choice between two reasonable layouts or components -> **taste**, PM decides and lists it.
- Visual direction (style, motion level, brand expression) -> **taste**, deferred to `ui-taste`; surfaced in the Gate B brief only if it changes what gets built.
- A new screen or flow the PRD did not include -> **user challenge**.

## Red flags

- "States: standard" - nothing is standard until it is written.
- Error copy that blames the user or says only "Something went wrong".
- Touch targets or contrast "to be checked in QA" - plan them now.
- A new component when the design system already has one.
