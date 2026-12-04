# Testing the frontend

Reference for `frontend-architecture`. The discipline (write the failing test first, watch it fail) comes from the `test-driven-development` skill; this file is what to test at each layer and how, with working code.

## 1. Layers

| Layer | Tool (use the project's) | Covers | Speed |
|---|---|---|---|
| Unit | Vitest / Jest | Pure logic: formatters, reducers, mappers, schema rules, key factories | ms |
| Component | Testing Library (+ MSW) or Playwright component tests | Each UI state, interactions, roles and labels | 10-100 ms |
| E2E | Playwright | One test per UI acceptance criterion; critical journeys | seconds |
| A11y | `@axe-core/playwright` in e2e; jsx-a11y lint | Zero serious/critical violations on new screens | inside e2e |
| Visual | Playwright `toHaveScreenshot()`, or Storybook + Chromatic / Lost Pixel | Key screens light/dark, mobile/desktop | seconds |

Most tests are component tests. E2E proves the acceptance criteria end to end; it is not where you test every edge case.

## 2. What to test per view: the state matrix

For each data-driven view, one component test per state from the screen map:

| State | Arrange (MSW) | Assert |
|---|---|---|
| Loading | `delay("infinite")` or slow handler | Skeleton/`aria-busy` present; no "No projects" text |
| Success | Default handler | Rows rendered by role (`getAllByRole("row")`) |
| Empty first-use | Empty handler, no filters | Explanation + primary action button |
| Empty no-results | Empty handler, filter in URL | Filter shown + "Clear filters" works |
| Error | 500 problem+json | Human message + "Try again" refetches |
| Validation | 422 with field errors | Message next to field, input preserved, focus on field |
| Partial | One widget's endpoint fails | Other widgets still render |

## 3. Component tests (Vitest + Testing Library + MSW)

```ts
// src/test/setup.ts
import "@testing-library/jest-dom/vitest";
import { setupServer } from "msw/node";
import { projectHandlers } from "../mocks/handlers/projects";
export const server = setupServer(projectHandlers.list);
beforeAll(() => server.listen({ onUnhandledRequest: "error" })); // unmocked request = test failure
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

```tsx
// src/test/render.tsx - fresh QueryClient per test, no retries (or errors take seconds)
export function renderWithProviders(ui: React.ReactElement, { url = "/" } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NuqsTestingAdapter searchParams={new URL(url, "http://x").search}>{ui}</NuqsTestingAdapter>
    </QueryClientProvider>,
  );
}
```

```tsx
// src/features/projects/ProjectList.test.tsx
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

test("shows projects from the API", async () => {
  renderWithProviders(<ProjectList />);
  const table = await screen.findByRole("table", { name: "Projects" });
  expect(within(table).getByRole("link", { name: "Apollo" })).toBeInTheDocument();
});

test("first-use empty state offers to create a project", async () => {
  server.use(projectHandlers.empty);
  renderWithProviders(<ProjectList />);
  expect(await screen.findByText("No projects yet")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "New project" })).toBeInTheDocument();
});

test("no-results state shows the filter and clears it", async () => {
  server.use(projectHandlers.empty);
  renderWithProviders(<ProjectList />, { url: "/projects?status=archived" });
  await userEvent.click(await screen.findByRole("button", { name: "Clear filters" }));
  // assert on the URL adapter or on the refetched list
});

test("server error shows a retry that refetches", async () => {
  server.use(projectHandlers.error);
  renderWithProviders(<ProjectList />);
  expect(await screen.findByText(/could not load projects/i)).toBeInTheDocument();
  server.use(projectHandlers.list);
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("link", { name: "Apollo" })).toBeInTheDocument();
});

test("422 shows the server's field error and keeps input", async () => {
  server.use(projectHandlers.validation);
  renderWithProviders(<NewProjectForm onDone={() => {}} />);
  const name = screen.getByLabelText("Name");
  await userEvent.type(name, "Apollo");
  await userEvent.click(screen.getByRole("button", { name: "Create project" }));
  expect(await screen.findByText("Name already taken")).toBeInTheDocument();
  expect(name).toHaveValue("Apollo");
  expect(name).toHaveAttribute("aria-invalid", "true");
});
```

Query priority (Testing Library guidance): `getByRole` (with `name`) > `getByLabelText` > `getByPlaceholderText` > `getByText` > `getByTestId`. If you cannot find an element by role and name, a screen-reader user cannot either - fix the markup, not the query.

Use `user-event`, not `fireEvent`, for interactions: it simulates the full event sequence (focus, keydown, input, keyup).

## 4. E2E (Playwright)

One test per UI acceptance criterion, named after it.

```ts
// e2e/projects.spec.ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("AC-3: creating a project shows it in the list", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "New project" }).click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Name").fill("Apollo");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Apollo" })).toBeVisible();

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations).toEqual([]);
});

test("AC-4: filters survive a reload", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Archived" }).click();
  await expect(page).toHaveURL(/status=archived/);
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveText("Archived");
});
```

Config essentials:

```ts
// playwright.config.ts
export default defineConfig({
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173", trace: "on-first-retry" },
  webServer: { command: "npm run dev:mock", url: "http://localhost:5173", reuseExistingServer: !process.env.CI },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "mobile", use: devices["Pixel 7"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  retries: process.env.CI ? 1 : 0, // a retry that passes is still a flake to fix; check the report
});
```

Run against the mock in CI; run against the real backend before release (`E2E_BASE_URL`).

### Network control in e2e

```ts
await page.route("**/projects*", (r) => r.fulfill({ status: 500, contentType: "application/problem+json",
  body: JSON.stringify({ title: "Internal error", status: 500 }) }));
```

Use for error paths you cannot trigger with the mock server.

## 5. Visual tests

```ts
test("projects page visual", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.getByRole("table", { name: "Projects" })).toBeVisible();
  await expect(page).toHaveScreenshot("projects.png", { fullPage: true, animations: "disabled", mask: [page.getByTestId("relative-time")] });
});
```

- Generate baselines on the CI OS (fonts render differently per OS); commit them.
- Mask dynamic content (times, avatars, random data). Seed data.
- Review every diff. Never run `--update-snapshots` blindly to make CI green.

## 6. Flake rules

```
A FLAKY TEST IS A BUG. EITHER IN THE TEST OR IN THE APP.
```

| Flake cause | Fix |
|---|---|
| Fixed sleeps (`waitForTimeout`) | Web-first assertions: `await expect(locator).toBeVisible()` auto-waits |
| Asserting before data arrives | `findBy*` (Testing Library) or `expect.poll` |
| Shared state between tests | Fresh QueryClient, `server.resetHandlers()`, isolated test users/data |
| Animations | `animations: "disabled"` for screenshots; `prefers-reduced-motion` emulation |
| Time/date | Fake timers or fixed clock (`page.clock.setFixedTime`) |
| Order-dependent tests | Run with `--shard`/random order locally to detect |
| Real race in the app (double submit, stale response wins) | That is an app bug. Fix it; keep the test. |

Use the `systematic-debugging` skill on any flake you cannot explain in five minutes.

## 7. Checklist

- [ ] Component test per state in the state matrix
- [ ] MSW `onUnhandledRequest: "error"`; retries off in tests
- [ ] Queries by role and accessible name
- [ ] E2E per UI acceptance criterion, with axe
- [ ] Visual baselines reviewed, generated on CI OS
- [ ] No sleeps; zero known flakes
