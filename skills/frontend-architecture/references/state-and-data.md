# State and data from the contract

Reference for `frontend-architecture`. Examples use React + TanStack Query + openapi-fetch + React Hook Form + Zod because they are common; translate the pattern, not the library, if the project uses something else (SWR, RTK Query, Vue Query, SvelteKit loaders, Valibot, TanStack Form).

## 1. Generate the typed client

Never hand-write request/response types. Pick one generator and commit its config.

| Generator | Output | Good when |
|---|---|---|
| `openapi-typescript` + `openapi-fetch` | Types only + a tiny typed fetch wrapper | You want minimal runtime and full control |
| Orval | Typed client + TanStack Query hooks + MSW handlers + Zod schemas | You want hooks and mocks generated too |
| Hey API (`@hey-api/openapi-ts`) | Typed SDK with plugins (TanStack Query, Zod, Valibot) | Plugin ecosystem, SDK style |
| `openapi-generator` | Many languages | Non-TS clients |

```jsonc
// package.json
{
  "scripts": {
    "api:gen": "openapi-typescript ../../docs/superskill/contracts/app.openapi.yaml -o src/api/schema.d.ts",
    "api:check": "npm run api:gen && git diff --exit-code src/api/schema.d.ts"
  }
}
```

Run `api:check` in CI: if the contract changed and the client was not regenerated, the build fails.

Wrap the client once. Features import `api`, never `fetch` with string URLs.

```ts
// src/api/client.ts
import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "./schema";

export class ApiError extends Error {
  constructor(public problem: Problem, public status: number, public requestId?: string) {
    super(problem.title ?? `HTTP ${status}`);
  }
}
export type Problem = {
  type?: string; title?: string; status?: number; detail?: string; instance?: string;
  errors?: { pointer?: string; field?: string; detail: string }[]; // extension; match your contract
};

const auth: Middleware = {
  async onRequest({ request }) {
    const token = await getAccessToken();           // from your auth layer
    if (token) request.headers.set("Authorization", `Bearer ${token}`);
    return request;
  },
};

export const api = createClient<paths>({ baseUrl: import.meta.env.VITE_API_URL });
api.use(auth);

// Turn { data, error, response } into data-or-throw so query libraries see errors.
export function unwrap<T>(r: { data?: T; error?: unknown; response: Response }): T {
  if (r.error !== undefined || !r.response.ok) {
    const p = (r.error ?? {}) as Problem;
    throw new ApiError(p, r.response.status, r.response.headers.get("x-request-id") ?? undefined);
  }
  return r.data as T;
}
```

## 2. Reads: query keys and cache

Rules:
- The query key contains every input that changes the response (path params, filters, cursor, locale).
- Keys are hierarchical so invalidation can be broad or narrow: `["projects"]`, `["projects", {status}]`, `["projects", id]`.
- One key factory per resource; never spell keys inline in five places.

```ts
// src/features/projects/keys.ts
export const projectKeys = {
  all: ["projects"] as const,
  list: (f: { status: "active" | "archived"; sort: string }) => ["projects", "list", f] as const,
  detail: (id: string) => ["projects", "detail", id] as const,
};

// src/features/projects/queries.ts
export function useProjects(f: { status: "active" | "archived"; sort: string }) {
  return useInfiniteQuery({
    queryKey: projectKeys.list(f),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.GET("/projects", { params: { query: { ...f, cursor: pageParam } } }).then(unwrap),
    getNextPageParam: (last) => last.next_cursor ?? undefined, // field names come from the contract
    placeholderData: keepPreviousData,                         // keep old rows visible while refetching
  });
}
```

Set `staleTime` deliberately (e.g. 30 s for lists users edit, minutes for reference data). The default of 0 refetches on every mount and window focus, which is correct but can be noisy.

## 3. URL state

Anything a user would share, bookmark or expect to survive refresh: filters, sort, tab, search, cursor of a paginated table, selected item in a master-detail view.

```tsx
import { useQueryState, parseAsStringEnum, parseAsString } from "nuqs";

const [status, setStatus] = useQueryState(
  "status", parseAsStringEnum(["active", "archived"]).withDefault("active"));
const [q, setQ] = useQueryState("q", parseAsString.withDefault("").withOptions({ throttleMs: 300 }));
```

Validate URL params like any input: unknown enum values fall back to defaults, never crash the page.

## 4. Writes: mutations, invalidation, idempotency

```ts
export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateProjectBody) =>
      api.POST("/projects", {
        body,
        headers: { "Idempotency-Key": crypto.randomUUID() }, // only if the contract defines it
      }).then(unwrap),
    onSuccess: (project) => {
      qc.setQueryData(projectKeys.detail(project.id), project);
      return qc.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}
```

Generate the idempotency key once per user intent (per form submission), not per network retry, or retries create duplicates. Store it in a ref created when the form is opened.

### Optimistic update with rollback

Only for safe, likely-to-succeed actions (toggle, rename, reorder). Never for payments or irreversible actions.

```ts
useMutation({
  mutationFn: (v: { id: string; starred: boolean }) =>
    api.PATCH("/projects/{id}", { params: { path: { id: v.id } }, body: { starred: v.starred } }).then(unwrap),
  onMutate: async (v) => {
    await qc.cancelQueries({ queryKey: projectKeys.detail(v.id) });
    const prev = qc.getQueryData<Project>(projectKeys.detail(v.id));
    qc.setQueryData<Project>(projectKeys.detail(v.id), (p) => p && { ...p, starred: v.starred });
    return { prev };
  },
  onError: (_e, v, ctx) => { if (ctx?.prev) qc.setQueryData(projectKeys.detail(v.id), ctx.prev); toast.error("Could not update. Try again."); },
  onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: projectKeys.detail(v.id) }),
});
```

## 5. Forms with a shared schema

One schema, two enforcers. The client validates for fast feedback; the server validates for truth.

Sources for the client schema, best first:
1. Generated from the OpenAPI contract (Orval `zod` output, Hey API Zod/Valibot plugin).
2. A shared schema package in a TS monorepo used by both server and client.
3. Hand-written - only if 1 and 2 are impossible, with a test that round-trips the contract examples through it.

```tsx
const schema = createProjectBody; // generated Zod schema
type Values = z.infer<typeof schema>;

function NewProjectForm({ onDone }: { onDone: () => void }) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "" } });
  const create = useCreateProject();

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await create.mutateAsync(values);
      onDone();
    } catch (e) {
      if (e instanceof ApiError && (e.status === 422 || e.status === 400)) {
        applyProblemToForm(e.problem, form.setError); // field errors from the server
        return;
      }
      form.setError("root", { message: "Could not create the project. Your input is kept - try again." });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <label htmlFor="name">Name</label>
      <input id="name" {...form.register("name")}
        aria-invalid={!!form.formState.errors.name}
        aria-describedby={form.formState.errors.name ? "name-error" : undefined} />
      {form.formState.errors.name && <p id="name-error">{form.formState.errors.name.message}</p>}
      {form.formState.errors.root && <p role="alert">{form.formState.errors.root.message}</p>}
      <button type="submit" disabled={create.isPending}>{create.isPending ? "Creating..." : "Create project"}</button>
    </form>
  );
}
```

React Hook Form focuses the first invalid field on submit by default (`shouldFocusError: true`). Keep it on.

### Mapping problem details to fields

```ts
export function applyProblemToForm<T extends FieldValues>(p: Problem, setError: UseFormSetError<T>) {
  for (const err of p.errors ?? []) {
    // JSON Pointer "/name" or "/address/city" -> "name" / "address.city"
    const path = err.field ?? err.pointer?.replace(/^\//, "").replaceAll("/", ".");
    if (path) setError(path as Path<T>, { type: "server", message: err.detail });
  }
  if (!p.errors?.length) setError("root" as Path<T>, { type: "server", message: p.detail ?? p.title ?? "Request failed" });
}
```

The extension member name (`errors`, `invalid_params`, ...) and its shape come from your contract. Do not guess; read it.

## 6. Mocks

### Prism (whole app against the spec)

```bash
npx @stoplight/prism-cli mock docs/superskill/contracts/app.openapi.yaml --port 4010
# request a specific example or status for a scenario:
curl -H "Prefer: code=422" http://localhost:4010/projects -X POST -d '{}'
```

Prism validates requests against the spec, so it catches the frontend sending wrong shapes.

### MSW (tests, Storybook, e2e)

```ts
// src/mocks/handlers/projects.ts
import { http, HttpResponse, delay } from "msw";
import type { components } from "../../api/schema";
type Project = components["schemas"]["Project"];

const base = import.meta.env.VITE_API_URL;
export const projects: Project[] = [/* fixtures that satisfy the schema */];

export const projectHandlers = {
  list: http.get(`${base}/projects`, () => HttpResponse.json({ items: projects, next_cursor: null })),
  empty: http.get(`${base}/projects`, () => HttpResponse.json({ items: [], next_cursor: null })),
  slow: http.get(`${base}/projects`, async () => { await delay(1500); return HttpResponse.json({ items: projects, next_cursor: null }); }),
  error: http.get(`${base}/projects`, () =>
    HttpResponse.json({ type: "about:blank", title: "Internal error", status: 500 },
      { status: 500, headers: { "content-type": "application/problem+json" } })),
  validation: http.post(`${base}/projects`, () =>
    HttpResponse.json({ title: "Invalid request", status: 422, errors: [{ pointer: "/name", detail: "Name already taken" }] },
      { status: 422, headers: { "content-type": "application/problem+json" } })),
};
```

Rules:
- Fixtures are typed from the generated schema, so a contract change breaks them at compile time.
- No field in a mock that is absent from the contract.
- When the real backend lands, run e2e against it. A mismatch is a bug on whichever side diverged from the spec: report it, do not patch the mapper.

## 7. Server components and loaders

With server components or route loaders, reads usually move to the server and the client cache shrinks:
- Fetch in the server component/loader with the same typed client (server instance with server credentials).
- Pass plain serializable data down; never pass secrets or full DB rows.
- Prefetch on the server and hydrate the client cache (`HydrationBoundary` in TanStack Query) when client components need to refetch or mutate.
- Mutations via server actions still go through the contract API or the same service layer the API uses, and re-check authorization.

## 8. Checklist

- [ ] Client generated; `api:check` in CI
- [ ] One key factory per resource; keys include every input
- [ ] Shareable state in the URL, validated
- [ ] Mutations invalidate affected keys; idempotency key per user intent where the contract defines it
- [ ] Optimistic updates have rollback and settle with a refetch
- [ ] Form schema generated or shared; server field errors mapped
- [ ] MSW handlers for list/empty/slow/error/validation; fixtures typed from schema
