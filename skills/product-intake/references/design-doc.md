# The written design - shape, example, builder check

Part of `product-intake` (steps 7-9).

A plain document a talented builder in the domain could plan from without going back to the user. Short for S/M, full for L. It is the input for `writing-prds` and `product-discovery`; it is not a PRD.

## Shape

```markdown
# <Thing> - design

## Intent
<What this is and why it matters to the user, in their words where possible. 2-4 sentences.>

## Goals / non-goals / anti-goals
- Goal: <outcome, not feature>
- Non-goal: <plausible thing we are deliberately not doing this time>
- Anti-goal: <result that makes this a failure even if it works>

## Constraints
<Stack, deadlines, budget, compliance, conventions, things the user ruled out.>

## Approaches
| Option | Summary | Trade-off | Effort | Picked? |
|---|---|---|---|---|
| A | ... | ... | S | |
| B | ... | ... | M | yes - <why, tied to the intent> |

## The how (decided)
- <decision> (user)
- <decision> (my call - <reason>)

## Left to the builder
<Choices a sensible builder can make without changing what gets built.>

## Open questions
<Only if any; each with who decides and by when.>

## Assignment (M/L, required)
<one real-world action> by <date>, measured by <number>

## Kill/Continue (M/L, required)
By <date>, if <falsifiable test on behavior or money> is not true, <narrow | change direction | stop>.
```

Mark provenance on every decision: `(user)` or `(my call - reason)`. A call recorded as the user's when it was yours is a decision made in secret.

## Worked example (M)

```markdown
# Invoice reminders - design

## Intent
Freelancers using the app spend Fridays chasing unpaid invoices by hand. They want to
"get paid without chasing" (user, 2026-12-04). Today 41% of sent invoices are paid late
(query on invoices table, last 90 days).

## Goals / non-goals / anti-goals
- Goal: invoices are paid without the freelancer sending a manual reminder.
- Non-goal: dunning for subscriptions; SMS reminders; custom reminder schedules.
- Anti-goal: clients complain about spam, or a paid invoice still triggers a reminder.

## Constraints
Existing Node/Postgres app; mail via `mailer.enqueue`; Stripe account exists (user).

## Approaches
| Option | Summary | Trade-off | Effort | Picked? |
|---|---|---|---|---|
| A | Cron reminders from invoice table | May nag clients who paid offline | S | |
| B | Stripe payment link + webhook marks paid, reminders stop on payment | Webhook ops | M | yes - only B stops reminders automatically, which is the point |
| C | Manual "chase list" screen | Still manual | S | |

## The how (decided)
- Reminders at +3, +7 and +14 days after due date (user).
- One "mark as paid" button for offline payments (my call - covers bank transfers).
- Reminder copy reuses the invoice email layout (my call - consistency, less design work).

## Left to the builder
Job scheduling mechanism; webhook retry strategy within Stripe's documented behavior.

## Assignment
Turn on reminders for the 12 freelancers on the beta list by 2026-12-18, measured by
invoices paid within 7 days of due date (baseline 59%).

## Kill/Continue
By 2027-01-15, if fewer than 70% of reminded invoices are paid within 7 days, stop and test
the chase-list approach (C) instead.
```

## Builder check prompt (L)

Dispatch a fresh general-purpose subagent (mid-tier model is enough) with:

```
You are a talented <DOMAIN, e.g. "full-stack engineer", "course designer">. You have
been handed a design document and asked to plan building what it describes. You
cannot talk to the person who wrote it.

Read <DOCUMENT_PATH>.

Report only the questions you would still need answered before you could plan this
well: places where you would have to guess and a wrong guess would matter. For each,
give the question and why the answer changes the plan. Rank by importance.

Skip anything the document leaves to the builder, anything you could reasonably decide
yourself, and wording nitpicks. If nothing important is left, say "nothing important left".
```

Without a subagent tool, do the same read yourself as a separate pass, after the doc is written.

Sort the answers into *answered already* / *minor* / *theirs* (see SKILL.md step 8). Bring only *theirs*, in one message, most important first.

## The approval message

```
Design written: docs/superskill/brief.md (section "Invoice reminders").
Calls I made - check these while reading:
  1. "Mark as paid" button for offline payments.
  2. Reminder email reuses the invoice layout.
Approve, or tell me what to change. On approval I write the PRD-lite.
```

---
Adapted from obra/superpowers `brainstorming` (MIT).
