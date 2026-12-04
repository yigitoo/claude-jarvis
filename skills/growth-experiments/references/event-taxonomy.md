# Event taxonomy and tracking plan

Reference for `growth-experiments`. One naming convention, written down before code, enforced in review. Analytics tools differ (PostHog, Amplitude, Mixpanel, Segment, GA4, RudderStack); the convention does not.

## 1. Event naming

```
<object>_<action>     snake_case, object first, action in past tense
```

| Good | Bad | Why bad |
|---|---|---|
| `signup_completed` | `Signup`, `signUpSuccess` | No action / camelCase |
| `project_created` | `create_project` | Verb first, present tense |
| `invite_sent` | `click_invite_button` | UI mechanics instead of business meaning |
| `plan_upgraded` | `upgrade_v2_final` | Versions and noise in the name |
| `checkout_started` | `Checkout Started` | Spaces and Title Case break queries |
| `report_generated` | `report_generated_from_template` | Variant belongs in a property (`source: "template"`) |

Rules:
- One concept = one event. Distinguish variants with properties, not new names.
- Prefer business events (`invite_sent`) over generic clicks. Track generic UI clicks only where a decision depends on them, with a clear name (`upgrade_cta_clicked { placement }`).
- Use a fixed verb list: `viewed`, `started`, `completed`, `created`, `updated`, `deleted`, `sent`, `accepted`, `failed`, `upgraded`, `downgraded`, `canceled`, `exported`, `imported`, `connected`, `disconnected`. Adding a verb needs review.
- GA4 note: GA4 has its own recommended event names (`sign_up`, `purchase`, `begin_checkout`). If GA4 is the main tool, map your taxonomy to them in the tracking layer rather than mixing conventions in code.

## 2. Properties

- `snake_case` keys; consistent types across events (`plan` is always a string enum, never sometimes an ID).
- Enumerations listed in the tracking plan; unknown values rejected in dev.
- Amounts in minor units + currency (`amount_minor: 2900, currency: "USD"`); timestamps UTC ISO 8601.
- Booleans start with `is_` / `has_`.

**Context on every event** (set once by the SDK/wrapper, not per call):

| Property | Notes |
|---|---|
| `user_id` | After identify; internal ID, never email |
| `anonymous_id` | Before identify; aliased on signup/login |
| `account_id` | B2B: the workspace/org, for group analytics |
| `session_id` | Tool-generated |
| `platform` | `web`, `ios`, `android`, `server` |
| `app_version` | Build version |
| `utm_source` ... `utm_content` | First-touch on the user profile; last-touch on the session |
| `locale`, `country` | If relevant and allowed |

## 3. Identity

1. Anonymous visitor gets `anonymous_id` (tool default).
2. On signup or login: `identify(user_id, traits)` and alias the anonymous ID so pre-signup events join the user.
3. B2B: `group("account", account_id, traits)` so funnels and retention can be computed per account.
4. On logout: `reset()` so the next user on the device is not merged.
5. Server-side events use the same `user_id` and `account_id`.

## 4. Client vs server

| Event type | Where | Why |
|---|---|---|
| Signup, activation, payment, plan change, cancellation | Server | Ad blockers and closed tabs drop client events; money must be exact |
| Page/screen views, UI interactions, client-only states | Client | Only the client knows |
| Experiment exposure (`experiment_viewed`) | Where assignment is evaluated | Exposure must match what the user actually saw |

Server example (TypeScript, tool-agnostic wrapper):

```ts
// Fires only after the transaction commits.
await db.transaction(async (tx) => {
  const project = await tx.projects.insert(input);
  tx.afterCommit(() =>
    analytics.track({
      event: "project_created",
      user_id: ctx.userId,
      account_id: ctx.accountId,
      properties: { project_id: project.id, source: input.templateId ? "template" : "blank", template_id: input.templateId ?? null },
    }),
  );
});
```

Typed client wrapper (prevents typos and wrong properties at compile time):

```ts
type Events = {
  signup_completed: { method: "email" | "google" | "github" };
  project_created: { project_id: string; source: "template" | "blank"; template_id: string | null };
  invite_sent: { invitee_role: "admin" | "member"; count: number };
  experiment_viewed: { experiment_key: string; variant: string };
};
export function track<E extends keyof Events>(event: E, props: Events[E]) {
  posthog.capture(event, props); // or amplitude.track / mixpanel.track / analytics.track
}
```

Generate the `Events` type from the tracking plan if it lives as YAML/JSON.

## 5. Privacy and consent

- No PII in event properties: no emails, names, phone numbers, free-text fields, full URLs containing tokens or emails. Use internal IDs.
- Consent: where required (EU/UK ePrivacy and GDPR, several US state laws), non-essential tracking starts only after consent; the PM decides the policy for Global Privacy Control / Do Not Track signals, written in the PRD.
- Data minimization: track what a decision needs; set retention in the tool.
- Session replay: mask all inputs by default; exclude sensitive pages (billing, settings with secrets).
- Document processors (analytics vendor) in the privacy policy; sign DPAs (with `security-hardening` / legal).

## 6. Tracking plan template

Keep in the PRD metrics section or `docs/superskill/marketing/tracking-plan.md`.

```markdown
# Tracking plan - v3 (2026-12-01)

| Event | Trigger (exact) | Properties (type) | Source | Owner WO | Funnel stage | Status |
|---|---|---|---|---|---|---|
| `signup_completed` | Account row committed and email verified | `method` (enum: email, google, github) | server | WO-0012 | Acquisition | live |
| `project_created` | Project row committed | `project_id` (string), `source` (enum: template, blank), `template_id` (string or null) | server | WO-0014 | Activation | live |
| `report_generated` | Report job finished successfully | `report_id` (string), `row_count` (int) | server | WO-0015 | Activation | planned |
| `invite_sent` | Invite email queued | `invitee_role` (enum: admin, member), `count` (int) | server | WO-0019 | Referral | planned |
| `pricing_viewed` | Pricing page rendered | `referrer_page` (string) | client | WO-0022 | Revenue | live |

Activation definition: `report_generated` >= 1 within 7 days of `signup_completed`.
Changelog: v3 added `template_id`; v2 renamed nothing (see deprecations).
Deprecated: `create_project` (v1) -> `project_created`; dual-fired until 2026-12-31.
```

"Trigger (exact)" is the most important column: "when the user clicks Create" and "when the row commits" give different numbers.

## 7. Versioning and renames

- Never rename a live event silently. Add the new event, dual-fire for a transition period, migrate dashboards and saved queries, then stop the old one and mark it deprecated in the plan.
- Never change a property's type in place; add a new property.
- Version the plan (v1, v2...) with a changelog.

## 8. QA before an event counts as done

- [ ] Event fires exactly once per trigger (no double-fire on re-render or retry).
- [ ] Visible in the tool's live/debug view with correct properties and types.
- [ ] Identity correct: anonymous before signup, joined after.
- [ ] Server events fire only after commit; failed transactions emit nothing (or a `_failed` event if wanted).
- [ ] UTM params captured on landing and attributed to signup.
- [ ] Automated test: unit test on the wrapper call (or a contract test that the emitted payload matches the plan's schema).
- [ ] Dashboard/funnel for the feature built and linked in the work order.
