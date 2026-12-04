# Prompts to try

Copy-paste these into Claude Code (or any agent with superskill installed). The mode in
brackets is what the router (skill descriptions, with `skills/superskill/references/routing.md` as fallback) should pick.

## Full pipeline (L)

1. `Use superskill: I want to build a booking app for independent yoga teachers. Start with intake.` [Full pipeline]
2. `superskill: turn this idea into an MVP plan with a PRD, API contract and work orders - a tool that reminds freelancers to send invoices.` [Full pipeline]

## Feature (M)

3. `Add team invites to this app. Size it first, then write a PRD-lite and the work orders.` [Feature]
4. `We need CSV export on the reports page. Plan it with superskill and freeze the contract before anyone codes.` [Feature]

## PM only

5. `Here are 14 feature requests from customers (pasted below). Prioritize them with RICE and tell me what to build next quarter.` [PM only]
6. `Define a North Star metric and HEART signals for our onboarding flow.` [PM only]

## Bug

7. `Checkout sometimes charges twice. Find the root cause before changing anything.` [Bug]
8. `This test is flaky on CI but passes locally - debug it systematically.` [Bug]

## Frontend

9. `Build the pricing page from docs/superskill/marketing/copy-deck-landing.md. Make it feel premium but not generic.` [Frontend + ui-taste]
10. `Audit this dashboard for WCAG 2.2 AA and Core Web Vitals, then fix the top issues.` [Frontend]

## Backend

11. `Design the REST API for comments with cursor pagination, RFC 9457 errors and idempotent POSTs. Write the OpenAPI contract first.` [Backend]
12. `Which stack should we use for a real-time collaborative editor? Give me the decision matrix and an ADR.` [Backend]
13. `Run a security review of our auth flow against OWASP Top 10:2025.` [Backend / Review]

## Marketing

14. `Write positioning for this product, then a landing page copy deck with stable keys.` [Marketing]
15. `Plan a Show HN and Product Hunt launch for next month with a T-minus checklist.` [Marketing]
16. `Set up an analytics event taxonomy and UTM conventions for our signup funnel.` [Marketing / growth]

## Review and QA

17. `Review this branch with the full review panel. Do not trust the PR description.` [Review]
18. `QA the signup flow in a real browser, fix what breaks, and add regression tests.` [QA]

## Release

19. `We're ready to ship v1.2. Run the release readiness gate and draft the release notes and PR body.` [Release]

## Orchestrate

20. `The plan is approved. Execute the ready work orders with subagents, keep the ledger, and only stop for the four stop conditions.` [Orchestrate]
21. `Show me the board and tell me what is blocked and why.` [Orchestrate]
