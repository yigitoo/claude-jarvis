# Acceptance criteria - patterns and anti-patterns

Part of `writing-prds` (step 4). Criteria are the contract between the PM and every implementer and reviewer downstream: they become work-order acceptance criteria and test names verbatim.

## The edge checklist

For each story, walk this list and write a scenario for every line that applies. Skipping a line is a decision; note it under non-goals if deliberate.

| Edge | Question | Example scenario title |
|---|---|---|
| Happy path | What does success look like, exactly? | Send reminder for overdue invoice |
| Empty / zero | What if there is nothing? | No overdue invoices - job sends nothing |
| Boundary | Exactly at the limit? | Invoice due today is not overdue |
| Invalid input | Malformed, too long, wrong type? | Reject reminder schedule with negative days |
| Permission | Wrong user, logged out, revoked? | Another user cannot view reminder history |
| Upstream failure | Mail provider down, webhook late, timeout? | Mail provider error - retried, not duplicated |
| Concurrency / repeat | Double click, job runs twice, retries? | Job running twice in a day sends one reminder |
| State conflict | Item changed in between? | Invoice paid between job start and send - no reminder |
| Time | Time zones, DST, month ends? | Due date interpreted in freelancer's time zone |
| Scale | Many items, long lists? | 500 overdue invoices - all processed within 1 hour |
| Accessibility | Keyboard, screen reader? | Reminder status announced to screen readers |
| Analytics | Is the event recorded? | Exactly one `reminder_sent` event per sent reminder |

## Good vs bad

<Bad>
```gherkin
Scenario: Reminders work
  Given the user has invoices
  When reminders are sent
  Then it works correctly and errors are handled
```
No values, no observable outcome, "works correctly" and "handled" decide nothing.
</Bad>

<Good>
```gherkin
Scenario: Mail provider failure does not duplicate reminders
  Given an overdue invoice due 2026-12-01
  And the mail provider returns an error on the first attempt and success on the second
  When the daily reminder job runs on 2026-12-04
  Then the client receives exactly one reminder
  And the invoice shows "Reminder 1 sent on 2026-12-04"
```
Concrete dates, a named failure, an exact count, an observable result.
</Good>

<Bad>
```gherkin
Scenario: Create reminder
  When POST /api/reminders is called with {invoiceId}
  Then a row is inserted into reminders
```
Implementation detail. The PRD does not know the endpoint or the table; the contract does.
</Bad>

## Writing rules

1. **Concrete values.** Dates, amounts, counts, exact copy where the copy matters ("Add an email for Acme Ltd to send reminders").
2. **Observable outcomes.** What the user sees, receives, or what a report shows - not internal state.
3. **One behavior per scenario.** Two "Then" lines are fine if they describe one behavior; two behaviors means two scenarios.
4. **Exact counts beat lower bounds.** "Exactly one email", not "an email" - duplicates are a real bug class.
5. **Name the failure.** "Mail provider returns 503", not "an error occurs".
6. **Copy belongs to the copy deck** when there is one (`copywriting`); reference the key or quote the string.
7. **No mocks in the language.** Criteria describe the product, not the test harness.

## Non-behavioral criteria

Some acceptance is not Given/When/Then. Write it as a checkable statement with the tool or method:

- "Lighthouse accessibility score unchanged or better on /invoices; axe reports 0 serious issues on the reminder settings panel."
- "p95 of GET /invoices?status=overdue < 300 ms with 10k invoices in staging (k6, 50 rps, 5 min)."
- "Reminder email passes SPF and DKIM on the staging domain (checked with a mail-tester service)."

## From criteria to tests

In `writing-plans`, each scenario becomes one failing test first. The scenario title is the test name:

```ts
test("Mail provider failure does not duplicate reminders", async () => { /* ... */ })
```

A criterion that cannot become a test is not finished: rewrite it until it can.
