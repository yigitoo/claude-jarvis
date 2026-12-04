# Playwright recipes

Part of `browser-qa`. Every snippet here was run green against `@playwright/test` 1.65 and `@axe-core/playwright` 4.14 (Chromium, desktop and Pixel 7 profiles) on a small signup page. Adapt selectors and URLs; keep the patterns.

Selector rule: query the way a user perceives the page - `getByRole`, `getByLabel`, `getByText` - and fall back to `getByTestId` only for elements with no accessible name. Never select by CSS class. Never use `page.waitForTimeout()` in a test; web-first assertions (`await expect(locator).toHaveText(...)`) auto-wait.

## Install

```bash
npm i -D @playwright/test @axe-core/playwright
npx playwright install chromium          # add firefox webkit for cross-browser runs
npx playwright test                      # run
npx playwright test --project=mobile -g "double click"   # one project, one test
npx playwright show-report               # HTML report; traces open from there
```

## 1. Config with viewports, traces and a dev server

`playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'python3 -m http.server 4173 --directory site',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
});
```

Replace `webServer.command` with the app's own start command (`npm run dev`, `npm run preview`). `trace: 'retain-on-failure'` gives a step-by-step trace (DOM snapshots, network, console) for every failure - attach it to the QA issue. Keep `retries: 0` while hunting bugs: a retry that passes hides the flake you are looking for.

## 2. Guard fixture: fail on console errors and failed requests

`tests/fixtures.ts` - every test that requests `allowErrors` fails if the page logged a console error, threw an uncaught exception, got a 4xx/5xx from the app's origin, or had a request fail. Tests that force an error opt in with a regex.

```ts
import { test as base, expect } from '@playwright/test';

// Fails any test that logs a console error, throws an uncaught exception,
// or gets a 4xx/5xx from same-origin requests - unless the test opts out.
type Guards = { consoleErrors: string[]; failedRequests: string[]; allowErrors: (re: RegExp) => void };

export const test = base.extend<Guards>({
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    await use(errors);
  },
  failedRequests: async ({ page, baseURL }, use) => {
    const failed: string[] = [];
    page.on('response', (res) => {
      if (res.status() >= 400 && baseURL && res.url().startsWith(baseURL)) failed.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    });
    page.on('requestfailed', (req) => failed.push(`FAILED ${req.method()} ${req.url()} ${req.failure()?.errorText}`));
    await use(failed);
  },
  allowErrors: async ({ consoleErrors, failedRequests }, use) => {
    const allowed: RegExp[] = [];
    await use((re) => allowed.push(re));
    const unexpected = [...consoleErrors, ...failedRequests].filter((e) => !allowed.some((re) => re.test(e)));
    expect(unexpected, 'console errors / failed requests').toEqual([]);
  },
});
export { expect };
```

Import `test` and `expect` from `./fixtures` instead of `@playwright/test`.

## 3. Flow recipes

`tests/signup.spec.ts` - one test per recipe: happy path with evidence screenshot, forced 500, slow network, double submit, offline, axe scan, keyboard order, frozen clock, worst-case input.

```ts
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

test.describe('signup', () => {
  test('happy path shows Saved', async ({ page, allowErrors }) => {
    await page.route('**/api/signup', (route) => route.fulfill({ status: 201, json: { id: 'u_1' } }));
    await page.goto('/');
    await page.getByLabel('Email').fill('ana@example.test');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByRole('status')).toHaveText('Saved');
    await page.screenshot({ path: `qa/screenshots/signup-success-${test.info().project.name}.png`, fullPage: true });
  });

  test('server error shows a recoverable message', async ({ page, allowErrors }) => {
    allowErrors(/500/); // expected: we force it
    await page.route('**/api/signup', (route) => route.fulfill({ status: 500, contentType: 'application/problem+json', body: '{"title":"boom"}' }));
    await page.goto('/');
    await page.getByLabel('Email').fill('ana@example.test');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByRole('status')).toHaveText(/went wrong/);
  });

  test('slow network shows a pending state', async ({ page, allowErrors }) => {
    await page.route('**/api/signup', async (route) => {
      await new Promise((r) => setTimeout(r, 1500)); // simulated latency, not a test wait
      await route.fulfill({ status: 201, json: {} });
    });
    await page.goto('/');
    await page.getByLabel('Email').fill('ana@example.test');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByRole('status')).toHaveText('Saving...');
    await expect(page.getByRole('status')).toHaveText('Saved');
  });

  test('double click submits once', async ({ page, allowErrors }) => {
    let calls = 0;
    await page.route('**/api/signup', async (route) => { calls++; await new Promise((r) => setTimeout(r, 300)); await route.fulfill({ status: 201, json: {} }); });
    await page.goto('/');
    await page.getByLabel('Email').fill('ana@example.test');
    await page.getByRole('button', { name: 'Sign up' }).dblclick();
    await expect(page.getByRole('status')).toHaveText('Saved');
    expect(calls).toBe(1);
  });

  test('offline shows an offline message', async ({ page, context, allowErrors }) => {
    allowErrors(/FAILED|ERR_INTERNET_DISCONNECTED/);
    await page.goto('/');
    await context.setOffline(true);
    await page.getByLabel('Email').fill('ana@example.test');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByRole('status')).toHaveText(/offline/);
    await context.setOffline(false);
  });

  test('has no WCAG 2.2 AA violations detectable by axe', async ({ page, allowErrors }) => {
    await page.goto('/');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} nodes - ${v.help}`)).toEqual([]);
  });

  test('keyboard: tab order reaches every control in visual order', async ({ page, allowErrors }) => {
    test.skip(test.info().project.name === 'mobile', 'no hardware keyboard on mobile profile');
    await page.goto('/');
    const order: string[] = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      order.push(await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        return el.getAttribute('aria-label') || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent?.trim() || el.tagName;
      }));
    }
    expect(order).toEqual(['Email', 'Name', 'Sign up']);
    await expect(page.getByRole('button', { name: 'Sign up' })).toBeFocused();
  });

  test('frozen clock renders a stable date', async ({ page, allowErrors }) => {
    await page.clock.setFixedTime(new Date('2026-02-28T23:30:00Z'));
    await page.goto('/');
    await expect(page.locator('#time')).toHaveText('2026-02-28');
  });

  test('worst-case input does not break layout', async ({ page, allowErrors }) => {
    await page.goto('/');
    await page.getByLabel('Name').fill('Maximilian Alexander Featherstonehaugh-Wellington-Montgomery 👩‍👩‍👧‍👦');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, 'horizontal scroll').toBe(false);
  });
});
```

Notes on the recipes:

- **Forced errors** use `page.route(pattern, route => route.fulfill(...))`; `route.fulfill({ json })` sets the JSON content type for you. Use `route.abort('failed')` to simulate a network failure for one request only.
- **Slow network**: the `setTimeout` lives inside the route handler - it delays the *server*, the test itself still waits on conditions.
- **Double submit**: count calls in the route handler; assert exactly one.
- **axe** finds a subset of WCAG failures (missing names/labels, contrast, ARIA misuse). It does not replace the keyboard pass, focus checks, or screen-reader spot checks. Scope a scan with `.include('#checkout')`; never `.disableRules(...)` to make a scan pass without a written reason.
- **Keyboard** test skips the mobile project; keep it on desktop projects.
- **Clock**: `page.clock.setFixedTime(date)` freezes `Date.now()`/`new Date()`; use `page.clock.install({ time })` plus `page.clock.runFor(ms)` / `fastForward(ms)` when timers must advance (session expiry, debounce, countdowns).

## 4. Other recipes

```ts
// Mobile emulation for one test file
import { devices } from '@playwright/test';
test.use({ ...devices['iPhone 13'] });

// Network failure for a single request
await page.route('**/api/avatar', (route) => route.abort('failed'));

// Wait for the specific response instead of sleeping
const saved = page.waitForResponse((r) => r.url().endsWith('/api/save') && r.request().method() === 'POST');
await page.getByRole('button', { name: 'Save' }).click();
expect((await saved).status()).toBe(200);

// Non-DOM condition (job finished, email sent) - poll an API
await expect.poll(async () => (await request.get(`/api/jobs/${id}`)).json().then((j) => j.status), { timeout: 10_000 }).toBe('done');

// Seed state through the API, not the UI (fast, deterministic)
test.beforeEach(async ({ request }) => {
  await request.post('/api/test/seed', { data: { scenario: 'empty-account' } });
});

// Reuse a signed-in session: run a setup project once, then load storageState
//   setup:  await page.context().storageState({ path: 'playwright/.auth/user.json' });
//   config: use: { storageState: 'playwright/.auth/user.json' }   (git-ignore playwright/.auth)

// Dialogs: Playwright auto-dismisses; accept explicitly when the flow needs it
page.once('dialog', (d) => d.accept());

// Visual regression (only for stable, reviewed screens)
await expect(page).toHaveScreenshot('pricing.png', { maxDiffPixelRatio: 0.01 });
```

Seed endpoints like `/api/test/seed` must exist only in test builds and refuse to run in production.

## 5. Exploration script (not a test): screenshots + health per viewport

For a quick baseline or a site you cannot add tests to. Save as `qa/explore.mjs` in the project (or the scratch dir), run `node qa/explore.mjs http://localhost:3000 .superskill/reports/screenshots`.

```js
// Usage: node explore.mjs <url> [outDir]
import { chromium, devices } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:4173';
const out = process.argv[3] ?? 'qa/screenshots';
fs.mkdirSync(out, { recursive: true });

const viewports = {
  mobile: devices['iPhone 13'],
  tablet: { viewport: { width: 768, height: 1024 } },
  desktop: { viewport: { width: 1280, height: 800 } },
};

const browser = await chromium.launch();
for (const [name, opts] of Object.entries(viewports)) {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  const res = await page.goto(url, { waitUntil: 'networkidle' });
  const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  console.log(JSON.stringify({ viewport: name, status: res?.status(), title: await page.title(), overflowX, problems }));
  await context.close();
}
await browser.close();
```

It prints one JSON line per viewport (`status`, `title`, `overflowX`, `problems`) - paste those lines into the report's baseline section.

## 6. Without Playwright: HTTP-level checks

```bash
# status, timing and size for a list of routes
for p in / /pricing /signup /api/health; do
  curl -sS -o /dev/null -w "%{http_code} %{time_total}s %{size_download}B  $p\n" "http://localhost:3000$p"
done
# security headers present?
curl -sSI http://localhost:3000/ | grep -iE 'content-security-policy|strict-transport|x-content-type|referrer-policy'
```

Report browser-only checks as **not done** when this is all you could run.
