# Developer experience lens (APIs, SDKs, CLIs, webhooks, agent tools)

Part of `plan-review`. Runs when the plan exposes anything another developer or another agent consumes: an HTTP API, SDK, CLI, webhook, config file format, MCP tool, plugin interface. Its users read errors, not screens.

## Inputs

The contract (OpenAPI, event schemas, CLI spec, tool schemas), the docs work orders, existing public surfaces for consistency, `api-design` conventions.

## Walk the developer journey

Write one line per stage for this surface, as a newcomer would experience it:

| Stage | Question | Finding if... |
|---|---|---|
| Discover | How do they learn it exists and what it does? | No reference entry or README section in scope |
| Install / auth | How many steps until a credential works? | More than one page of reading; secrets pasted into code |
| First success | Steps from zero to one working call | More than a handful of steps or minutes |
| Integrate | Does it fit their language and patterns? | Inconsistent naming, pagination or casing with the rest of the API |
| Debug | When it fails, does the error say what to do? | Generic 400/500, no request id, no doc link |
| Upgrade | Will a new version break them silently? | No versioning or deprecation policy stated |

**Time to first success:** count the steps. Target: minutes, one page. Write the count in the review: "TTFS: 4 steps (create key, install, copy example, run) - OK".

## Checks

- **Defaults and escape hatches** - opinionated defaults; every default overridable; no required flag that has an obvious default.
- **Errors as next steps** - every error names what went wrong and what to do. HTTP: RFC 9457 problem details with a stable `type` URI and a machine-readable code. CLI: actionable message to stderr, documented non-zero exit codes. An agent hitting the error unattended should know the safe next command.
- **Consistency** - naming, pagination, filtering, sorting, idempotency keys and versioning follow `api-design` everywhere, not just in the new endpoint.
- **Idempotency** - every non-idempotent POST that a client may retry (payments, sends) accepts an idempotency key or is designed to be safe on retry.
- **Agents are users too** - non-interactive flags (`--yes`, no prompts when stdin is not a TTY), structured output (`--json`), layered `--help`, deterministic exit codes, no ANSI color when not a TTY.
- **Webhooks** - signed payloads, documented retry schedule, an event id for de-duplication, a way to replay or list recent deliveries.
- **Upgrade safety** - versioning scheme stated (SemVer for libraries and CLIs, URL or header versioning for HTTP); deprecations announced with a date; breaking changes called out in the contract diff.
- **Docs and examples are scope** - a copy-paste example that works in context (real auth, real error handling) is a work order or part of one, not a follow-up.

## Example findings

| Finding | Class | Fix |
|---|---|---|
| `POST /invoices/{id}/mark-paid` returns 400 with plain text when already paid | mechanical | 409 problem+json, type `.../already-paid`, detail "Invoice INV-104 was paid on 2026-12-03" |
| Webhook handler has no event-id de-duplication | mechanical | Store processed Stripe event ids; acceptance criterion "replayed event is a no-op" |
| CLI `invoices remind` prompts for confirmation even in CI | mechanical | `--yes` flag; no prompt when not a TTY |
| Rename `mark-paid` to `payments` resource | taste | Decide; list in brief |
| Public SDK for reminders | user challenge | Scope addition; surface |

## Red flags

- "Docs later" for a public surface.
- An error with no instruction in it.
- A CLI that cannot run without a human at the keyboard.
- A breaking change hidden inside an "additive" contract update.
