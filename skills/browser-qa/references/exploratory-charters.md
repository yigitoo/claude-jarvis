# Exploratory charters and heuristics

Part of `browser-qa`. Use when writing charters (phase 2) and while exploring (phase 3). Exploratory testing is structured: a charter names a target, the resources, and the risk to discover; a time box keeps it honest; notes make it reproducible.

## Charter format

```
Charter: Explore <target: area/flow/feature>
         with <resources: data, persona, device, tool, condition>
         to discover <information: the risk or question>
Source:  <AC-x / PRD section / diff file / bug report>
Budget:  <15-30 min or N probes>
Notes:   <what you tried, in order, with evidence paths>
Result:  done | partial (what is left) | blocked (by what)
```

Good charters are specific enough to finish and broad enough to find surprises. "Explore the app" is too broad; "click Save with an empty name" is a test case, not a charter.

## Deriving charters

1. **One per acceptance criterion** that has a user-visible effect.
2. **One per risk area the diff touches**: map `git diff <base>...HEAD --name-only` to pages and flows.
3. **One per high-cost area** even if untouched: money, auth, data deletion, first-run experience.
4. **One for the worst-case data pass** on any page that renders user content.
5. **One for accessibility** of each changed page.

## Charter library

| Area | Charter |
|---|---|
| Signup / onboarding | Explore signup with empty, duplicate, unicode and very long inputs to discover validation gaps and confusing errors |
| Signup / onboarding | Explore the first-run experience as a brand-new account with zero data to discover dead ends and missing empty states |
| Auth | Explore login, logout, session expiry and back-button after logout to discover cached private pages and redirect loops |
| Auth | Explore deep links while signed out to discover lost return URLs and open redirects (`?next=https://evil.example`) |
| Permissions | Explore every changed page as a lower role and as another tenant to discover data leaks and missing server checks (change IDs in URLs) |
| Forms | Explore each form with paste, autofill, IME input and browser back to discover lost input and double submits |
| Payments | Explore checkout with declined cards, 3-D Secure, slow provider and retry to discover double charges and stuck orders (test mode only) |
| Lists / search | Explore lists with 0, 1, many (500+) items and long names to discover pagination, sorting and layout failures |
| Uploads | Explore upload with huge, empty, wrong-type and duplicate-name files to discover silent failures and missing limits |
| Notifications | Explore emails/toasts triggered by the flow to discover wrong recipients, duplicates and untranslated text |
| Offline / network | Explore the main flow on slow 3G and offline to discover missing loading states and unrecoverable errors |
| Settings | Explore changing and reverting each setting across two tabs to discover stale state and lost updates |
| Destructive actions | Explore delete/archive/cancel flows to discover missing confirmation, missing undo, and orphaned data |
| i18n | Explore with German (long words), Arabic (RTL) and CJK content to discover truncation, mirroring and font issues |
| Accessibility | Explore each changed page keyboard-only and at 200% zoom to discover traps, invisible focus and reflow failures |
| API (no UI) | Explore each new endpoint with missing, extra, wrong-type and boundary fields to discover 500s and contract drift |
| CLI (no UI) | Explore each command with no args, bad args, piped input and a read-only FS to discover crashes and zero exit codes on failure |

## Heuristics while exploring

**Touring heuristics** (pick one per session to vary your path):

- *Money tour* - follow everything that charges, refunds or changes a price.
- *Landmark tour* - jump between the main pages in an unusual order.
- *Back-alley tour* - visit the least-used features and settings.
- *Saboteur tour* - make every dependency fail: network, API, storage quota, permissions denied.
- *Antisocial tour* - do the opposite of what the UI suggests: cancel, back, close, refresh at every step.
- *Obsessive tour* - repeat the same action many times; double, triple click; spam Enter.

**Input heuristics:**

| Field type | Try |
|---|---|
| Text | empty, spaces only, leading/trailing spaces, 1 char, max, max + 1, emoji, combining accents, RTL, `<b>x</b>`, `"><script>alert(1)</script>`, `' OR 1=1 --`, newline, tab |
| Number | 0, -1, 1, max, max + 1, 1.5, `1e9`, `NaN`, empty, leading zeros, locale formats (`1.234,56`) |
| Date / time | today, past, far future, Feb 29, DST change day, month end, user in another timezone |
| Email | plus tags, subdomains, uppercase, IDN domain, very long local part, trailing space |
| File | 0 bytes, huge, wrong extension, right extension wrong content, duplicate name, name with unicode and spaces |
| Selection | none selected, all selected, the last one removed |

**State heuristics:** what happens if the user is not who the page assumes (signed out, other role, other tenant), the data is not what it assumes (empty, deleted meanwhile, edited in another tab), or time is not what it assumes (expired session, expired link, clock skew)?

## Worst-case data values (realistic, not random)

Use values a real person could type or a real system could return. Domains use `example.test`.

| Case | Value |
|---|---|
| Diacritics, several parts | José María Fernández de Córdoba |
| Apostrophe and hyphen | Siobhán O'Sullivan-Ní Bhriain |
| One name only | Kalani |
| One letter | O |
| Long but legal | Maximilian Alexander Featherstonehaugh-Wellington-Montgomery |
| CJK | 王小明, 佐藤 健太郎 |
| RTL | محمد عبد الرحمن, נועה כהן |
| Emoji / multi-codepoint grapheme | Ana 🌻, 👩‍👩‍👧‍👦 Okafor |
| Long email | maximilian.alexander.featherstonehaugh@engineering-operations.example.test |
| Long URL | https://workspace.example.test/projects/2026/q4/customer-onboarding-redesign/files?view=grid&sort=modified |
| German compound | Benachrichtigungseinstellungen verwalten |
| Mixed direction | تقرير Q4 Revenue النهائي |
| Counts | 0, 1, 2, 5, 11, 21, 101, 1,000, 1,234,567 (plural rules differ by language) |
| Money | -1,250.75; 1.234.567,89 €; ₹12,34,567.00 |
| Missing optional data | no avatar (null), broken avatar URL (404), bio "" vs null |

Typical root causes when these break: flex/grid children without `min-width: 0`; fixed widths sized for today's longest value; `charAt(0)` initials on emoji or decomposed accents; hard-coded plurals (`${n} members`); numbers and dates without `Intl` formatting; long unbroken strings without `overflow-wrap: anywhere`; physical `margin-left` instead of logical `margin-inline-start` in RTL; empty lists rendering nothing.

## Per-page checklist

For each page visited:

1. **Visual scan** - full-page screenshot at mobile and desktop; layout, images, alignment, overflow.
2. **Every control** - click each button/link; does it do what it says?
3. **Forms** - empty submit, invalid data, worst-case values, double submit.
4. **Navigation** - in and out, back button, deep link, mobile menu.
5. **States** - empty, loading, error, overflow.
6. **Console and network** - new errors or failed requests after each interaction.
7. **Accessibility** - axe scan, Tab through, Escape, zoom 200%.
8. **Auth boundaries** - never sign the user out or switch their accounts yourself; ask, or use seeded test accounts.

## Note-taking during a session

Write notes as you go, not afterwards:

```
14:02 C3 /settings/billing 375x812 - changed plan to Pro -> spinner 8s, no feedback (screens/qa-c3-01.png)
14:05 C3 refresh mid-change -> plan shows Pro but invoice preview shows Free (QA-004 candidate)
14:09 C3 repeat with network throttled -> same; console: "TypeError: cannot read 'amount' of undefined" (billing.tsx:88)
```

Each candidate issue becomes a numbered QA issue only after you reproduce it at least twice from a clean state.

Adapted from garrytan/gstack qa (worst-case values, issue taxonomy, per-page checklist) (MIT).
