# Versioning, changelog, release notes, docs sweep

Part of `shipping-releases` (step 4).

## Conventional Commits 1.0.0

```
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

- Common types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Only `feat` and `fix` are defined by the spec; the others are widely used conventions.
- Breaking change: `!` after the type/scope, or a `BREAKING CHANGE: <what and how to migrate>` footer.
- Examples:
  - `feat(reminders): send client reminders for overdue invoices`
  - `fix(webhooks): ignore replayed Stripe events`
  - `feat(api)!: require idempotency key on POST /payments` + footer `BREAKING CHANGE: clients must send Idempotency-Key; requests without it get 400`

## SemVer 2.0.0

For anything others depend on: libraries, public APIs, CLIs, apps with user-visible versions.

| Change since last release | Bump | From commits |
|---|---|---|
| Incompatible API change | MAJOR | any `!` or `BREAKING CHANGE` |
| Backward-compatible feature | MINOR | any `feat` |
| Backward-compatible fix only | PATCH | only `fix` (and non-user-facing types) |

- `0.y.z` is initial development: anything may change; many projects treat MINOR as breaking there - say which convention the project uses.
- Pre-releases: `1.4.0-rc.1`. Build metadata `+abc123` does not affect precedence.
- Versions follow compatibility, not size or feelings. A huge release with no breaking change is MINOR.
- Propose the bump at Gate C with the reason; never bump silently. The tag (`v1.4.0`) is created only after the user's go.

## Keep a Changelog 1.1.0

```markdown
# Changelog
All notable changes to this project are documented in this file.
The format is based on Keep a Changelog, and this project adheres to Semantic Versioning.

## [Unreleased]

## [1.4.0] - 2026-12-04
### Added
- Clients get reminder emails 3, 7 and 14 days after an invoice is due; reminders stop once the invoice is paid.
- "Mark as paid" button for invoices paid outside the app.
### Fixed
- Invoice list no longer shows paid invoices under "Overdue" after a refresh.

## [1.3.2] - 2026-11-20
### Security
- Updated the PDF library to fix a path traversal advisory.
```

Rules:
- Newest first; `[Unreleased]` at the top collects entries as work merges.
- Groups: Added, Changed, Deprecated, Removed, Fixed, Security.
- Dates are ISO 8601 (YYYY-MM-DD).
- Written for humans: what changed for them, not "refactor job runner". Internal-only changes usually stay out.
- Never delete or regenerate past entries. Edit wording only, and only to fix errors.
- Link versions to compare views at the bottom if the project does.

## Release notes

`node ../superskill/scripts/new.mjs release-notes "<version>"` -> `docs/superskill/releases/<version>.md`.

Structure:
1. **Headline:** what users can now do, in their words. "Get paid without chasing", not "Reminder subsystem v1".
2. **Why it matters:** one or two sentences tied to the problem from the brief.
3. **How to use it:** the steps or the setting; a screenshot path if there is UI.
4. **Breaking changes and migration:** exact steps, before/after examples.
5. **Known issues and limits:** honest, with workarounds.
6. **Thanks / links:** PRD, docs.

Bad: "Various improvements and bug fixes." Good: "Overdue invoices now remind your clients for you - at 3, 7 and 14 days - and stop the moment they pay."

## Docs sweep

For each new or changed public surface, check three doc types:

| Surface | Reference | How-to | Getting started |
|---|---|---|---|
| `POST /invoices/{id}/mark-paid` | API reference entry with errors | "Record an offline payment" | n/a |
| Setting "Reminders" | Settings page help | "Turn reminders on" | Mention in onboarding checklist? |

Flag gaps as follow-ups or a docs work order; do not mass-generate pages nobody asked for. Check that examples in docs still run (copy-paste them against staging).
