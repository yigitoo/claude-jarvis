# Root-cause tracing

Part of `systematic-debugging`, Phase 1 step 5. Use when the error surfaces deep in a call stack, when it is unclear where an invalid value came from, or when you need to know which test or request triggers a problem.

**Core principle:** bugs show up where a bad value is *used*, not where it is *made*. Trace backward through the call chain to the original trigger, fix there, then add defenses (`defense-in-depth.md`).

```
Found the immediate cause
  -> can you go one level up?   no -> you are at the origin (or a dead end: instrument, below)
  -> yes: what called this, with which value?
  -> is that the origin of the bad value?   no -> repeat
  -> yes: fix at the origin, then add validation at each layer it passed through
NEVER stop at "add a null check where it crashed".
```

## The procedure

1. **Observe the symptom precisely.** Exact message, file, line, value.
2. **Find the immediate cause** - the line that does the wrong thing with the value.
3. **Ask "what called this, with what?"** Write the chain down as you go.
4. **Keep going up** until you find where the bad value is created or where a good value turns bad.
5. **Fix at the origin.** Then decide which layers on the path deserve a guard.

## Worked example (TypeScript)

**Symptom:** during the test suite a stray `.git` directory appears inside `packages/core/` (the source tree).

**Immediate cause:**

```ts
await execFile('git', ['init'], { cwd: projectDir });
```

**Chain (written down while tracing):**

```
git init runs with cwd = ''             -> Node treats '' as process.cwd() = packages/core
  <- WorktreeManager.create(projectDir='')
  <- Session.initializeWorkspace()
  <- Session.create()
  <- test 'creates a session' calls Project.create('demo', ctx.tempDir)
  <- ctx = setupCoreTest() at module top level; ctx.tempDir is '' until beforeEach runs
```

**Origin:** the test read `ctx.tempDir` at collection time, before `beforeEach` populated it.

**Fix at origin:** make `tempDir` a getter that throws if accessed before setup. **Defenses:** `Project.create` rejects an empty directory; `WorktreeManager` refuses `git init` outside the OS temp dir when `NODE_ENV=test`; a debug log with the stack before `git init`.

The tempting symptom fix - `cwd: projectDir || os.tmpdir()` - would have hidden a test-setup bug and left every other consumer of `ctx.tempDir` wrong.

## When you cannot trace by reading: instrument

Log *before* the dangerous operation, with the context and the stack:

```ts
function gitInit(dir: string) {
  console.error('DEBUG gitInit', { dir, cwd: process.cwd(), env: process.env.NODE_ENV, stack: new Error().stack });
  return execFile('git', ['init'], { cwd: dir });
}
```

```bash
npx vitest run 2>&1 | grep -A 30 'DEBUG gitInit'
```

- In tests use `console.error` (stderr); app loggers are often silenced or buffered.
- Include the inputs, `cwd`, relevant env, a timestamp, and `new Error().stack`.
- Look for test file names and line numbers in the stack; group occurrences by parameter value.
- Remove the instrumentation before committing (or downgrade it to a real debug log if it earned its place).

Python equivalent: `import traceback, sys; print('DEBUG', dir, file=sys.stderr); traceback.print_stack()`. Go: `log.Printf("DEBUG dir=%q\n%s", dir, debug.Stack())`.

## Tracing in other shapes of system

| System | Where to look for the origin |
|---|---|
| HTTP API | Request log at the edge (exact body/headers), validation layer, mapper between DTO and domain. A correlation/request ID ties the hops together. |
| Frontend | Network panel (did the server send it wrong, or did the client transform it?), state store devtools history, the props chain. Break on the first render that has the bad value. |
| Database data | Who wrote the row? `created_at`/`updated_at`, audit tables, the migration or backfill that touched the column, triggers. |
| Message queue / jobs | The producer's payload (log at publish), retries that re-deliver stale payloads, deserialization defaults. |
| Build / CI | Which step produced the artifact; env vars at each step (print SET/UNSET, never values of secrets); cache keys restoring stale outputs. |
| Config | Precedence order (defaults < file < env < flags); print the *effective* config at startup. |

## Data-flow questions that find origins fast

- Where is this value created? (grep for the constructor, factory, literal, or the column write)
- Where is it transformed? (parsers, mappers, serializers, defaults like `?? ''`)
- What are all the paths that reach this call? (callers of the function - your editor's "find references", or `grep -rn "fnName("`)
- What is the value at each boundary? (log in/out per boundary, once)
- When did it become wrong - which commit? (`git bisect run`)
- Which input triggers it - which test, request, or row? (bisect the inputs: half the test files, half the rows, half the request fields)

## Finding which test triggers it

If something appears during the suite and you do not know which test causes it, bisect the test files with the skill's script:

```bash
bash <skill-dir>/scripts/find-polluter.sh --check 'packages/core/.git' --files 'packages/**/*.test.ts' --cmd 'npx vitest run {}'
```

## Anti-patterns

| Anti-pattern | Why it fails |
|---|---|
| Null check at the crash site | The bad value still flows to every other consumer. |
| `try/catch` that logs and continues | Converts a loud failure into silent corruption. |
| Defaulting (`x ?? fallback`) where the bug surfaced | Hides the missing value; the fallback is usually wrong for some caller. |
| Fixing the first plausible origin without confirming | Confirm with evidence (log, breakpoint, test) that the value is already bad there. |
| Stopping at a library boundary | Check what *you* passed in. Library bugs exist, but your input is the likelier origin. |

Adapted from obra/superpowers systematic-debugging root-cause-tracing (MIT).
