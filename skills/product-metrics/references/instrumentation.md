# Instrumentation plan - events that can carry a decision

Part of `product-metrics` (step 7). Kept with the PRD, or in `docs/superskill/marketing/tracking-plan.md` when shared with growth.

## The table

| Event | Trigger (exact) | Properties | Source | Feeds metric | Owner WO | Test |
|---|---|---|---|---|---|---|
| `reminder_sent` | Mail provider accepted the reminder | invoice_id, reminder_no (1-3), days_overdue, amount_bucket | server | Engagement; guardrail denominator | WO-0002 | "exactly one reminder_sent per sent reminder" |
| `invoice_paid` | Invoice status set to paid (webhook or button) | invoice_id, via (stripe/manual), days_after_due, reminders_before_paid | server | Success metric | WO-0003 | "paid via webhook records via=stripe" |
| `reminder_settings_changed` | User saves reminder settings | enabled (bool) | server | Adoption | WO-0004 | "toggle off records enabled=false" |

## Rules

- **Naming:** one convention across the product, e.g. `object_action` in snake_case, past tense (`invoice_paid`, not `PayInvoice` or `paid`). Never rename a live event without a migration plan (dual-write, then switch dashboards, then stop the old one).
- **Server-side for business-critical events.** Payments, sends, signups, activation: ad blockers, retries and closed tabs skew client events. Client events are fine for UI interactions (opened dialog, clicked tab).
- **Exactly-once semantics where counts matter.** Fire after the side effect succeeds; de-duplicate by an idempotency key (e.g. invoice_id + reminder_no). Test the double-fire case.
- **Properties are IDs and buckets, not raw PII.** No emails, names, free text or exact amounts if a bucket will do. Respect consent settings and the PRD's privacy notes; check `security-hardening` for data classification.
- **Every event has an acceptance criterion and a test.** "Given a successful send, then exactly one `reminder_sent` is recorded with reminder_no = 1."
- **Every event has an owner work order** and a metric it feeds. An event that feeds nothing is not tracked.
- **Schema:** write property types and allowed values; validate at the emitter if the analytics tool supports it.
- **UTM and attribution** conventions live in `growth-experiments`.

## Verifying events (Gate C)

1. Trigger each flow in staging.
2. Query the analytics store or event log: the event arrived, once, with the right properties and types.
3. Check the metric query returns a sane number for a known test case (one paid invoice -> late-payment rate for that test account is 0% or 100% as expected).
4. Record it in the Gate C check record (`shipping-releases`).

## Common failures

| Failure | Symptom | Prevention |
|---|---|---|
| Fired before the action succeeded | Counts higher than reality | Fire after commit / provider acceptance |
| Fired on every retry | Duplicates | Idempotency key |
| Client-only tracking | 10-30% missing, skewed by browser | Server-side for core events |
| Renamed silently | Dashboard drops to zero | Migration plan |
| Test traffic counted | Spikes from QA | `is_test` property or test-account filter |
| Bots | Signup spikes with zero activation | Bot filtering before analysis |
