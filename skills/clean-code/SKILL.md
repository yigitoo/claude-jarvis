---
name: clean-code
description: Use when writing or changing source code in any work order, during the refactor step of TDD, when self-reviewing before reporting DONE, when reviewing for maintainability, or when you notice duplicated types or constants, fat route handlers, repeated switch statements on the same kind, deep nesting, god files, `any`, or I/O calls buried in business logic.
---

# Clean Code (DRY, SOLID, no spaghetti)

## Overview

Tests prove the behavior is right; clean code keeps it changeable after that. Every concept lives in one place, every module has one reason to change, and the outside world (network, disk, clock, LLMs) enters through narrow, injected seams.

**Core principle:** one concept, one place. A type, constant, rule or helper is defined once and imported everywhere else.

## When to use

- Every work order that writes or changes source code, in every discipline.
- The REFACTOR step of `test-driven-development` (only on green).
- Self-review before reporting DONE; the clean-code lens in `code-review`.

**Not for:** rewriting untouched code "while you are here" (follow-up instead), or speculative abstraction before the third real case.

## The Iron Law

```
ONE CONCEPT, ONE PLACE.
If you are about to write something that already exists, import it - or move it so both callers can.
```

## Principles, made concrete

| Principle | What it means in a diff | Smell that violates it |
|---|---|---|
| **DRY** (single source of knowledge) | Wire types come from the contract (generated client, shared schema, `z.infer`); constants live in one module | Same interface/enum/regex/URL in two files; a hand-copied API type |
| **SRP** | One reason to change per module: transport -> application service -> domain -> adapters | A route handler that validates, runs SQL, formats email and logs metrics |
| **OCP** | A new variant = a new file + one registration line | `switch (kind)` repeated in five places; editing core code to add a provider |
| **LSP** | Every implementation honors the whole interface: errors, nullability, timing | An adapter that throws "not supported" for half the methods |
| **ISP** | Small, role-shaped interfaces (`Clock`, `IdGenerator`, `Mailer`) | A 20-method `Service` interface most callers use 2 methods of |
| **DIP** | Core depends on interfaces; concrete I/O injected at the composition root | `fetch`, `fs`, `new Date()`, a vendor SDK deep in business logic |
| **KISS / YAGNI** | Simplest structure meeting today's acceptance criteria | A plugin framework for one plugin; options nobody sets |

**DRY is about knowledge, not text.** Two lines that look alike but change for different reasons are not duplication - merging them couples unrelated features. Rule of three: extract on the third real occurrence; on the second if it is a contract type, a constant, or a business rule.

Concrete before/after TypeScript for each smell: `references/refactoring-catalog.md` (DRY, SOLID, KISS) and `references/readability-smells.md` (nesting, flags, primitives, errors, naming).

## Process (per work order)

Create a todo for each step.

1. **Map before writing.** Search for what already exists - types, helpers, constants, components:
   ```bash
   grep -rnE "(interface|type) Invite\b|INVITE_TTL|function formatMoney" src packages
   ```
   Reuse first. If the existing thing is in the wrong place for both callers, move it (in its own refactor commit).
2. **Place code by responsibility.** Decide the layer for each new piece: transport (route/controller/CLI) / application service (use case) / domain (rules, pure) / adapter (DB, HTTP, queue, LLM) / UI component / hook. One concept per file; name the file after the concept.
3. **Design seams.** Everything that touches the outside world sits behind a narrow interface and is injected. This is also what makes TDD possible.
4. **Test first, then code** (`test-driven-development`).
5. **Refactor on green.** Rename for intent, extract functions past ~40 lines, flatten nesting with guard clauses, replace repeated conditionals with a registry, delete dead code. Run tests after each step.
6. **Self-audit** with the checklist below before reporting DONE. Justified exceptions go in the report under Concerns.

## Worked example

Bad - one handler, five responsibilities, a hand-copied contract type, a magic number and hidden I/O:

```ts
// routes/invites.ts
interface Invite { id: string; email: string; role: 'admin' | 'member'; expiresAt: string } // copy of the contract

app.post('/invites', async (req, res) => {
  if (!req.body.email || !/^[^@]+@[^@]+$/.test(req.body.email)) return res.status(400).send('bad email');
  const existing = await db.query('select * from invites where email = $1', [req.body.email]);
  if (existing.rows.length) return res.status(409).send('exists');
  const invite: Invite = {
    id: crypto.randomUUID(), email: req.body.email, role: req.body.role ?? 'member',
    expiresAt: new Date(Date.now() + 604800000).toISOString(),
  };
  await db.query('insert into invites values ($1,$2,$3,$4)', [invite.id, invite.email, invite.role, invite.expiresAt]);
  await fetch('https://api.mailer.example/send', { method: 'POST', body: JSON.stringify({ to: invite.email }) });
  metrics.increment('invites.created');
  res.status(201).json(invite);
});
```

Good - thin transport, a use case with injected seams, one source for types and constants:

```ts
// packages/contracts: export type Invite = components['schemas']['Invite']  (generated from OpenAPI)
// src/invites/constants.ts
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// src/invites/createInvite.ts  (application service; no HTTP, no SQL, no vendor SDK)
export interface CreateInviteDeps { invites: InviteRepo; mailer: Mailer; clock: Clock; ids: IdGenerator; metrics: Metrics }

export async function createInvite(deps: CreateInviteDeps, cmd: CreateInviteCommand): Promise<Result<Invite, InviteError>> {
  if (await deps.invites.existsForEmail(cmd.email)) return err({ kind: 'invite-exists' });
  const invite: Invite = {
    id: deps.ids.next(), email: cmd.email, role: cmd.role,
    expiresAt: new Date(deps.clock.now().getTime() + INVITE_TTL_MS).toISOString(),
  };
  await deps.invites.insert(invite);
  await deps.mailer.sendInvite(invite);
  deps.metrics.increment('invites.created');
  return ok(invite);
}

// src/http/routes/invites.ts  (transport: parse -> call -> map)
app.post('/invites', async (req, res) => {
  const cmd = CreateInviteBody.parse(req.body);           // schema shared with the contract
  const result = await createInvite(deps, cmd);
  return result.ok ? res.status(201).json(result.value) : sendProblem(res, result.error);
});
```

The use case is now testable with in-memory fakes, the email provider can change without touching it, and the contract type cannot drift.

## Checklist (self-review and reviewer lens)

Structure
- [ ] No file over ~300 lines; no function over ~40 lines without a stated reason
- [ ] Transport layer thin: parse/validate -> call a service -> map result/error
- [ ] Variants use a registry or polymorphism, not repeated `switch`/`if` chains
- [ ] No circular imports; dependencies point inward (UI/transport -> services -> domain)

Single source of truth
- [ ] No re-declared types that exist in the contract/schema package
- [ ] Magic numbers and strings are named constants defined once (limits, TTLs, routes, event names)
- [ ] Shared helpers (HTTP client, error mapping, retry/backoff, parsing, formatting) exist once

Readability
- [ ] Names say intent (`expiresAt`, not `t2`); booleans read as questions (`isExpired`)
- [ ] Guard clauses / early returns; nesting depth <= 3
- [ ] Errors are explicit types or results with context; nothing swallowed
- [ ] Comments explain *why*; no commented-out code; no TODO without a follow-up item
- [ ] No boolean flag parameters that switch behavior (`render(true)`); split the function or use an options object with names

Types and safety
- [ ] Strict mode; no `any` / unchecked `as` casts (use `unknown` + validation at boundaries)
- [ ] Inputs validated once at the boundary, trusted inside; invalid states unrepresentable where cheap (unions, branded IDs)

Frontend specifics (`frontend-architecture`)
- [ ] Feature folders (`features/<name>/{components,hooks,api}`); one component per file
- [ ] Logic in hooks, components mostly presentational; server state in a query cache, not copied into local state
- [ ] No prop drilling deeper than two levels (context or store)
- [ ] Design tokens, not literal colors/spacing (`ui-taste`)

Quick audit commands (adapt to the stack):

```bash
# biggest files
find src -name '*.ts*' -not -path '*/node_modules/*' -print0 | xargs -0 wc -l | sort -n | tail -15
# the same type/interface name declared twice
grep -rhoE '^(export )?(interface|type) [A-Z][A-Za-z0-9]+' src | sed -E 's/^(export )?//' | sort | uniq -d
# untyped escapes
grep -rnE ':\s*any\b|as any\b|@ts-ignore' src
# repeated switch subjects
grep -rhoE 'switch \([a-zA-Z_.]+\)' src | sort | uniq -c | sort -rn | head
```

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Copying this type is faster than importing it" | Two definitions drift; the bug shows up in production. Import from the contract. |
| "I'll add one more case to this switch" | Third switch on the same kind? Registry. |
| "The handler is long but it works" | Long handlers hide untested branches. Extract a service. |
| "Let me build a generic framework for this" | YAGNI. Solve this work order; extract when the third case arrives. |
| "Those two functions look alike, merge them" | Only if they change for the same reason. |
| "I'll clean it up later" | Later is a follow-up nobody schedules. Refactor on green, now. |
| "Tests pass, so it's done" | Done also means the next person can change it safely. |
| "Injecting the clock is overkill" | It is one parameter, and it makes the expiry logic testable. |
| "Refactoring this other module is related" | Separate commit, and only if the work order covers it; otherwise a follow-up. |

## Red flags - STOP

- Typing an `interface` whose name already exists in the contract package.
- A literal number with units (ms, bytes, cents) in logic.
- `fetch`, `fs`, `Date.now()`, `Math.random()` or a vendor SDK inside a domain/service function.
- A file you are editing crosses ~300 lines and you are adding more.
- A new abstraction with exactly one implementation and no second in the plan.
- Refactoring while tests are red.

## Quick reference

| Smell | Refactoring (section in refactoring-catalog / readability-smells) |
|---|---|
| Duplicated contract type | Import generated/inferred type (1) |
| Duplicated constant/regex | Extract constant module (2) |
| Fat handler | Extract application service (3) |
| Repeated switch on kind | Registry / polymorphism (4) |
| "Not supported" methods | Split interface; honor contract (5) |
| Fat interface | Role interfaces (6) |
| I/O in domain | Inject a port (7) |
| Speculative generality | Inline it (8) |
| Deep nesting | Guard clauses (9) |
| Boolean flag parameter | Split function / named options (10) |
| Primitive obsession | Value object / branded type (11) |
| Swallowed errors | Result type or typed error (12) |

## Integration

- **With:** `test-driven-development` (refactor step, seams), `code-review` (clean-code lens).
- **Architecture context:** `backend-architecture` (modular monolith, module boundaries), `frontend-architecture` (feature folders, state), `api-design` (contracts as the type source), `data-modeling`.
- **Speed concerns** belong to `performance-optimization` - do not trade clarity for unmeasured speed.
- **References:** `references/refactoring-catalog.md`, `references/readability-smells.md`.
