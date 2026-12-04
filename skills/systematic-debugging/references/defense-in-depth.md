# Defense in depth

Part of `systematic-debugging`, Phase 4 step 4. Use after you have fixed a bug at its origin, when the bug was caused by invalid data, and the same class of bad data could reach the same place by another path.

**Core principle:** one validation point says "we fixed the bug". A check at every layer the data passes through says "this bug is now structurally impossible". Different layers catch different paths: other callers, refactors, mocks in tests, new entry points.

**Proportion matters.** Defense in depth is for bug classes that are likely to recur or expensive when they do (money, data loss, destructive operations, security boundaries). A typo in a label needs a regression test, not four layers.

## The four layers

### Layer 1 - Entry-point validation

Reject obviously invalid input at the system boundary (HTTP handler, CLI parser, queue consumer, public function of a module). Parse into a typed value once; trust it inside.

```ts
import { z } from 'zod';

const CreateProject = z.object({
  name: z.string().trim().min(1).max(100),
  workingDirectory: z.string().min(1),
});

export async function createProject(input: unknown, deps: Deps) {
  const cmd = CreateProject.parse(input);              // throws a typed validation error -> 422 problem+json
  if (!(await deps.fs.isDirectory(cmd.workingDirectory))) {
    throw new ValidationError('workingDirectory', 'must be an existing directory');
  }
  return deps.projects.create(cmd);
}
```

### Layer 2 - Business-logic invariants

Ensure the data makes sense for *this* operation, even if a caller skipped layer 1 (internal callers, scripts, tests, future code).

```ts
export function initializeWorkspace(projectDir: string, sessionId: string) {
  if (!projectDir) throw new InvariantError('initializeWorkspace: projectDir is empty');
  // ...
}
```

Prefer types that make invalid states unrepresentable (`NonEmptyString`, branded IDs, enums instead of strings) - a type is a check that runs at compile time on every path.

### Layer 3 - Environment and blast-radius guards

Refuse dangerous operations in contexts where they can only be bugs.

```ts
export async function gitInit(dir: string, env = process.env) {
  if (env.NODE_ENV === 'test') {
    const target = path.resolve(dir);
    const tmp = path.resolve(os.tmpdir());
    if (!target.startsWith(tmp + path.sep)) {
      throw new Error(`refusing git init outside ${tmp} during tests: ${target}`);
    }
  }
  // ...
}
```

Other examples: refuse `DELETE` without `WHERE` in a data-fix script; require `--confirm <env-name>` for scripts that touch production; cap a bulk operation at N rows unless `--all` is passed; database constraints (`NOT NULL`, `CHECK`, `UNIQUE`, foreign keys) as the last word on data integrity.

### Layer 4 - Observability for forensics

When the other layers fail, make the next occurrence easy to diagnose: a structured log with context before the risky operation, a metric or alert on the invariant violation, the request ID in the error.

```ts
logger.warn({ event: 'workspace.init', projectDir, sessionId, cwd: process.cwd() }, 'initializing workspace');
```

Never log secrets or PII to make debugging easier (`security-hardening`).

## Applying it

1. **Trace the data flow** of the bad value (`root-cause-tracing.md`): where it originates, every place it passes.
2. **Map the checkpoints** - entry, service, domain, adapter, storage.
3. **Decide per checkpoint** whether a guard earns its place (likelihood x cost). Write the reasoning in the debug log.
4. **Test each layer independently:** bypass layer 1 (call the service directly) and prove layer 2 catches it; call the adapter directly in test mode and prove layer 3 refuses.
5. **Keep the regression test for the original bug** - it guards the origin fix; the layer tests guard the defenses.

## Tests for the layers

```ts
test('service rejects an empty projectDir even when called directly', () => {
  expect(() => initializeWorkspace('', 's1')).toThrow(/projectDir is empty/);
});

test('git init refuses to run outside the temp dir under NODE_ENV=test', async () => {
  await expect(gitInit('/home/someone/src', { NODE_ENV: 'test' })).rejects.toThrow(/refusing git init/);
});
```

## Anti-patterns

| Anti-pattern | Problem |
|---|---|
| Validating only in the UI | Every other client (API, scripts, retries) bypasses it. |
| Validating the same rule differently in each layer | Drift; one layer accepts what another rejects. Define the rule once (schema/type) and reuse it. |
| Guards that "fix" the data (`dir || tmpdir()`) | Silently changes behavior; fail loudly instead. |
| Swallowing guard errors in a catch-all | The guard exists to stop the operation. |
| Four layers on trivial code | Noise and maintenance cost. Match depth to risk. |

Adapted from obra/superpowers systematic-debugging defense-in-depth (MIT).
