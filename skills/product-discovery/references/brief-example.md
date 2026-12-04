# Worked brief - good vs bad

Part of `product-discovery` (step 9). One page, every section evidence-backed or marked unknown.

## Bad brief (common shape)

```markdown
# Brief: InvoiceAI
## Problem
Freelancers need a modern, AI-powered invoicing platform with a seamless experience.
## Users
Freelancers and small businesses.
## Market
The invoicing software market is huge and growing fast.
## Competitors
None really do AI invoicing well.
## Plan
Build the platform with invoices, expenses, time tracking, and AI insights.
```

What is wrong: the problem is a solution ("platform"), "seamless" is a feeling, the user is a category, the market claim has no source, the status quo is missing, there is no evidence, no assumption, no success signal, and the plan is a platform.

## Good brief

```markdown
---
title: "Invoice reminders"
date: 2026-12-04
status: approved
---
# Brief: Invoice reminders

## 1. Problem
Solo freelancers (designers, developers) struggle to get paid on time once an invoice
is sent, because chasing clients is awkward and easy to postpone. Today they set calendar
reminders and write nudge emails by hand on Fridays, which costs about 1-2 hours a week
and delays cash by 2-3 weeks. We know this because 41% of invoices sent in the app in the
last 90 days were paid after the due date (invoices table query, 2026-12-01), and 6 of 8
interviewed users described the same Friday routine.

## 2. Users
Primary: solo freelancer, 5-30 active clients, invoices monthly; consequence of the problem:
cash-flow gaps that force them to delay their own bills.
ICP trigger: first late payment above EUR 1,000.
Anti-persona: agencies with an accounts-receivable person (they already have a process).

## 3. Jobs
When an invoice passes its due date, I want the client reminded without me writing
anything, so I can get paid without feeling pushy.
Forces: push high (lost money), pull high, anxiety medium (looking pushy), habit low.

## 4. Evidence (ranked)
- Repeated behavior: 6/8 interviewees chase by hand weekly.
- Data: 41% late payment rate (own data).
- Gap: no evidence yet that users will connect Stripe.

## 5. Alternatives
| Alternative | Type | Likes | Hurts | Price | Switch if |
|---|---|---|---|---|---|
| Calendar + manual email | status quo | control over tone | forgets, takes time | 0 | setup < 10 min |
| Accounting suite reminders | indirect | automatic | heavy, pricey for solos | see vendor pricing page (cited in notes) | already using it |

## 6. Assumptions (riskiest first)
| # | Assumption | Type | Imp | Evid | Test | Kill line |
|---|---|---|---|---|---|---|
| 1 | Users connect Stripe | Viability | H | L | Fake door 2 wks | < 10% CTR by 2026-12-18 |
| 2 | 3 reminders are not spammy | Desirability | H | M | Concierge, 5 users | > 1 complaint / 20 |

## 7. Premises (confirmed by user 2026-12-04)
1. Late payment, not invoice creation, is the pain.
2. Reminders matter more than templates.
3. Stripe payment links are acceptable.

## 8. Approach
B: payment link + webhook stops reminders on payment (see design section).

## 9. Success signal
Late-payment rate for users with reminders on drops from 41% to 25% within 8 weeks of launch.

## 10. Open questions
- Reminder tone presets? Owner: PM, decide at PRD.
```

Every number has a source or says how it will be found. The plan is a wedge, not a platform.
