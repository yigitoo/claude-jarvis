# Clean code (DRY, SOLID, no spaghetti)

## Purpose / When to use

Every work order that writes or changes source code, in every discipline. Reviewers use it as a lens in `playbooks/engineering/code-review.md`. Tests prove behavior; this playbook keeps the code changeable after the behavior is right.

```
IRON LAW: ONE CONCEPT, ONE PLACE.
A type, constant, rule or helper is defined once and imported everywhere else.
If you are about to write something that already exists, import it - or move it so both callers can.
```

## Principles, made concrete

| Principle | What it means in a diff | Smell that violates it |
|---|---|---|
| **DRY** (single source of truth) | Wire types come from the contract (generated client, shared schema package, `z.infer`); constants live in one module | The same interface/enum/regex/URL in two files; a hand-written copy of an API type |
| **SRP** | A module has one reason to change: transport (routes, handlers) -> application services -> domain -> storage/adapters | A route handler that validates, queries SQL, formats email and logs metrics |
| **OCP** | New variant = new file + one registration line | `switch (kind)` repeated in five places; editing core code to add a provider |
| **LSP** | Every implementation of an interface honors the whole contract (errors, nullability, timing) | An adapter that throws "not supported" for half the methods |
| **ISP** | Small, role-shaped interfaces (`TaskRunner`, `Clock`, `IdGenerator`) | A 20-method "Service" interface most callers use 2 methods of |
| **DIP** | Core depends on interfaces; concrete fs/network/clock/LLM are injected at the composition root | `new Date()`, `fetch`, `fs` or a vendor SDK called deep in business logic |
| **KISS / YAGNI** | The simplest structure that meets the work order's acceptance criteria | Generic frameworks for one use case; config for things nobody configures |

DRY is about **knowledge**, not text: two lines that look alike but change for different reasons are not duplication. Do not merge them into a premature abstraction. Rule of three: extract on the third real occurrence, or on the second if it is a contract/type/constant.

## Process (per work order)

1. **Map before writing.** Search for existing types, helpers, constants and components you need (`grep -rn "interface Foo\|type Foo\|const FOO"`). Reuse first.
2. **Place code by responsibility.** Decide the layer for each new piece (transport / service / domain / adapter / UI component / hook). One concept per file; name the file after the concept.
3. **Design seams.** Anything that talks to the outside world (network, fs, time, randomness, LLM, OS) sits behind a narrow interface and is injected. That is also what makes TDD possible.
4. **Write the test, then the code** (`playbooks/engineering/tdd.md`).
5. **Refactor on green.** Rename for intent, extract functions over ~40 lines, flatten nesting with early returns, delete dead code.
6. **Self-audit** (checklist below) before reporting DONE.

## Checklist (self-review and reviewer lens)

Structure
- [ ] No file over ~300 lines; no function over ~40 lines without a reason stated in a comment
- [ ] Transport layer is thin: parse/validate -> call a service -> map result/error
- [ ] Variants use a registry or polymorphism, not repeated `switch`/`if` chains
- [ ] No circular imports; dependencies point inward (UI/transport -> services -> domain)

Single source of truth
- [ ] No re-declared types that exist in the contract/schema package
- [ ] Magic numbers and strings are named constants defined once (limits, TTLs, routes, event names)
- [ ] Shared helpers (HTTP client, error mapping, retry/backoff, parsing, formatting) exist once

Readability
- [ ] Names say intent (`expiresAt`, not `t2`); booleans read as questions (`isExpired`)
- [ ] Early returns; max nesting depth ~3
- [ ] Errors are explicit types/results with context; nothing swallowed silently
- [ ] Comments explain *why*, not *what*; no commented-out code; no TODO without an issue/follow-up

Types and safety
- [ ] Strict mode; no `any` / unchecked casts (use `unknown` + validation at boundaries)
- [ ] Inputs validated once at the boundary, trusted inside

Frontend specifics
- [ ] Feature folders (`features/<name>/{components,hooks,api}`); one component per file
- [ ] Logic in hooks, components mostly presentational; server state in a query cache, not copied into local state
- [ ] No prop drilling deeper than two levels (context or store)
- [ ] Design tokens, not literal colors/spacing (`playbooks/frontend/ui-taste/GUIDE.md`)

Quick audit commands (adapt to the stack):

```bash
# files that grew too big
find src -name '*.ts*' -not -path '*/node_modules/*' | xargs wc -l | sort -n | tail -15
# the same type/interface declared twice
grep -rhoE '^(export )?(interface|type) [A-Z][A-Za-z0-9]+' src | sort | uniq -d
# untyped escapes
grep -rn ': any\b\|as any\b' src
```

## Red flags

| Thought | Reality |
|---|---|
| "Copying this type is faster than importing it" | Two definitions drift; the bug shows up in production. Import from the contract. |
| "I'll add one more case to this switch" | Third switch on the same kind? Make a registry. |
| "This handler is long but it works" | Long handlers hide untested branches. Extract a service. |
| "Let me build a generic framework for this" | YAGNI. Solve this work order; extract when the third case arrives. |
| "Those two functions look alike, merge them" | Only if they change for the same reason. Coincidental similarity is not duplication. |
| "I'll clean it up later" | Later is a follow-up nobody schedules. Refactor on green, now. |
| "Tests pass, so it's done" | Done also means the next person can change it safely. Run the checklist. |

## Outputs

- Code that passes the checklist; any justified exception noted in the report under Concerns.
- Reviewer findings tagged with the principle violated (DRY, SRP, OCP, LSP, ISP, DIP, KISS).

## Related

- `playbooks/engineering/tdd.md` - seams and refactor-on-green
- `playbooks/engineering/code-review.md` - add "clean code" as a lens
- `playbooks/backend/architecture.md` - modular monolith and module boundaries
- `playbooks/frontend/frontend.md` - frontend architecture
