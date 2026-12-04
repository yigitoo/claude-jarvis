---
id: WO-0003
title: Waitlist page and signup form
role: frontend
status: done
priority: P0
size: M
depends_on: []
prd: docs/superskill/prd/waitlist-mvp.md#us-1
contract: docs/superskill/contracts/waitlist-mvp.openapi.yaml
owner: superskill-frontend
---

# WO-0003: Waitlist page and signup form

## Goal

A visitor lands on the hosted waitlist page, signs up in one step, and after confirming sees their position with a one-click referral link - fast, accessible and on-brand.

## Why

PRD-0001 US-1, US-2, US-3 (UI) and US-5 (embed). The hosted page is both the product surface and the marketing surface.

## Contract / Interfaces

### Consumes

- Contract operations `getWaitlist`, `createSignup`, `confirmSignup`, `resendConfirmation` - typed client generated from the OpenAPI file; mock server from the same file until WO-0001/0002 land.
- Copy deck keys `hero.*`, `form.*`, `confirm.*`, `faq.*`, `meta.*` (`docs/superskill/marketing/copy-deck.md`, WO-0004).
- ui-taste register: product, calm; one hero effect maximum.

### Produces

- Routes `/w/{slug}` (hosted page) and `/w/{slug}/confirm?token=` (confirmation page).
- `<SignupForm>` component reused by the embed bundle `embed.js` (US-5).
- Analytics events `signup_created`, `signup_confirmed`, `referral_link_copied`.

## Files

- Create: `web/app/w/[slug]/page.tsx`, `web/app/w/[slug]/confirm/page.tsx`, `web/components/signup-form.tsx`, `web/embed/embed.ts`, `web/lib/api.ts` (generated)
- Test: `web/components/signup-form.test.tsx`, `web/e2e/waitlist.spec.ts`

## Acceptance criteria

1. **Given** the page loads, **when** I submit a valid email with consent, **then** the form shows "Check your inbox" (copy `form.success`) and focus moves to the message.
2. **Given** the API returns 422 Problem Details, **when** shown, **then** the error text from `errors[].detail` appears inline under the field and is announced (`aria-live="polite"`).
3. **Given** a valid confirmation link, **when** opened, **then** I see my position and referral link; "Copy link" copies it and confirms visually and to screen readers.
4. **Given** a 410 response, **when** shown, **then** I see `confirm.expired` and a resend button.
5. **Given** a mobile mid-range device profile, **then** LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 on `/w/{slug}` (lab run).
6. **Given** keyboard-only and screen-reader use, **then** the flow is completable and axe reports 0 violations at WCAG 2.2 AA.

## Out of scope

- Maker dashboard and stats UI. Custom themes per waitlist. Final copy (comes from WO-0004).

## Definition of Done

- [x] All acceptance criteria met and covered by tests written first
- [x] Contract honored exactly (client generated from the frozen file)
- [x] Lint, typecheck, unit and e2e tests pass - output pasted in the report
- [x] Accessibility (axe, keyboard) and Core Web Vitals lab check done
- [x] ui-taste review checklist passed (motion budget, states, no AI-slop patterns)
- [x] Report written with status, files changed, evidence

## Test plan

| Criterion | Test (type, file or command) |
|---|---|
| 1, 2 | component, `signup-form.test.tsx` |
| 3, 4 | e2e Playwright against the mock server, `waitlist.spec.ts` |
| 5 | Lighthouse CI, mobile profile |
| 6 | `@axe-core/playwright` in `waitlist.spec.ts` + manual keyboard pass |

## Notes

- First report was DONE_WITH_CONCERNS (placeholder copy). Ruling: swap to copy-deck keys once WO-0004 is done - copy is final - cost if wrong: one string PR.
