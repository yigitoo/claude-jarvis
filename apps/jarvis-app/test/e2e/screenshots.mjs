// Captures every main screen on iPhone 15 and desktop, dark and light, against the mock daemon.
// Usage: npm run build && node test/e2e/screenshots.mjs [outDir]
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { APP_DIR, chromium, devices, pairedContext, startMock, withDesktopBridge } from "./harness.mjs";
import { shootVoicePill } from "./voicePillShots.mjs";

const OUT = resolve(process.argv[2] ?? join(APP_DIR, "..", "..", "docs", "jarvis", "screenshots"));
const phone = { ...devices["iPhone 15"] };
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const SETTLE_MS = 900;

/** name, path, device, optional step to reach the state. */
const shots = [
  ["home", "/#/", "phone"],
  ["task-running", "/#/t/t_rate", "phone"],
  ["approvals", "/#/", "phone", async (p) => p.getByRole("button", { name: /Approvals, \d+ waiting/ }).first().click()],
  ["task-report", "/#/t/t_report", "phone"],
  ["artifact-chart", "/#/t/t_report", "phone", async (p) => p.getByRole("button", { name: /Commits by area/ }).click()],
  ["artifact-table", "/#/artifacts", "phone", async (p) => p.getByRole("button", { name: /Slowest tests/ }).click()],
  ["artifacts", "/#/artifacts", "phone"],
  ["actions", "/#/actions", "phone"],
  ["gestures", "/#/gestures", "phone"],
  ["brain", "/#/brain", "phone", async (p) => p.getByRole("searchbox", { name: "Search the brain" }).fill("jarvis")],
  ["brain-page", "/#/brain/decisions%2Fconnectivity", "phone"],
  ["settings", "/#/settings", "phone"],
  ["home", "/#/t/t_rate", "desktop"],
  ["task-report-split", "/#/t/t_report", "desktop", async (p) => p.getByRole("button", { name: /Commits by area/ }).click()],
  ["artifacts-table", "/#/artifacts", "desktop", async (p) => p.getByRole("button", { name: /Slowest tests/ }).click()],
  ["artifact-markdown", "/#/artifacts", "desktop", async (p) => p.getByRole("button", { name: /Week 49 engineering report/ }).click()],
  ["approvals", "/#/t/t_report", "desktop", async (p) => p.getByRole("button", { name: /Approvals, \d+ waiting/ }).first().click()],
  ["brain-page", "/#/brain/projects%2Fjarvis", "desktop"],
  ["settings", "/#/settings", "desktop"],
  ["gestures", "/#/gestures", "desktop"],
];

async function shoot(browser, baseUrl, scheme, [name, path, kind, step]) {
  const ctx = await pairedContext(browser, { ...(kind === "phone" ? phone : desktop), colorScheme: scheme });
  const page = await ctx.newPage();
  await page.goto(baseUrl + path);
  await page.waitForLoadState("load");
  if (step) await step(page);
  await page.waitForTimeout(step ? SETTLE_MS * 2 : SETTLE_MS);
  await page.screenshot({ path: join(OUT, `app-${kind}-${name}-${scheme}.png`) });
  await ctx.close();
}

async function shootPair(browser, baseUrl, scheme) {
  for (const [kind, opts] of [["phone", phone], ["desktop", desktop]]) {
    const ctx = await browser.newContext({ ...opts, colorScheme: scheme, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/#pair=K7Q4M2XP`);
    await page.waitForLoadState("load");
    await page.screenshot({ path: join(OUT, `app-${kind}-pair-${scheme}.png`) });
    await ctx.close();
  }
}

/** The desktop app: macOS main window (narrow, drag strip) and the HUD opened at /hud. */
async function shootDesktopApp(browser, baseUrl, scheme) {
  const main = await withDesktopBridge(await pairedContext(browser, { viewport: { width: 900, height: 640 }, deviceScaleFactor: 2, colorScheme: scheme }));
  const page = await main.newPage();
  await page.goto(`${baseUrl}/#/t/t_report`);
  await page.waitForLoadState("load");
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(OUT, `app-mac-main-${scheme}.png`) });
  await main.close();
  await shootHud(browser, baseUrl, scheme);
}

async function shootHud(browser, baseUrl, scheme) {
  const ctx = await withDesktopBridge(await pairedContext(browser, { viewport: { width: 440, height: 320 }, deviceScaleFactor: 2, colorScheme: scheme }), "hud");
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/hud`);
  await page.waitForLoadState("load");
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(OUT, `app-mac-hud-${scheme}.png`) });
  await ctx.close();
}

await mkdir(OUT, { recursive: true });
const mock = await startMock();
const browser = await chromium.launch();
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
try {
  if (!only || only.test("voice-pill")) await shootVoicePill(browser, mock.baseUrl, OUT);
  for (const scheme of (process.env.SCHEMES ?? "dark,light").split(",")) {
    if (!only || only.test("pair")) await shootPair(browser, mock.baseUrl, scheme);
    if (!only || only.test("hud")) await shootDesktopApp(browser, mock.baseUrl, scheme);
    for (const s of shots) if (!only || only.test(`${s[2]}-${s[0]}`)) await shoot(browser, mock.baseUrl, scheme, s);
  }
  console.log(`screenshots: ${OUT}`);
} finally {
  await browser.close();
  mock.stop();
}
