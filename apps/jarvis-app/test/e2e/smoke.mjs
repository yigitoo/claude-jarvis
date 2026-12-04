// End-to-end smoke test against the mock daemon, inside a stand-in for the desktop bridge.
// Pair -> create a task -> watch it stream -> approve -> done -> open the live artifact.
// Usage: npm run build && node test/e2e/smoke.mjs
import assert from "node:assert/strict";
import { chromium, PAIR_CODE, startMock, withDesktopBridge } from "./harness.mjs";

const TIMEOUT_MS = 15_000;

async function step(name, run) {
  const started = Date.now();
  await run();
  console.log(`  ok  ${name} (${Date.now() - started} ms)`);
}

async function main(page, baseUrl) {
  await step("pairs from the #pair= link and clears the code from the URL", async () => {
    await page.goto(`${baseUrl}/#pair=${PAIR_CODE}`);
    assert.ok(!page.url().includes(PAIR_CODE), "pair code left in the URL");
    await page.getByRole("button", { name: "Pair" }).click();
    await page.getByRole("textbox", { name: /Message to Jarvis/ }).waitFor();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("jarvis.device") ?? "null"));
    assert.ok(stored?.token, "device token not stored");
  });

  await step("creates a task and streams its progress", async () => {
    await page.getByRole("textbox", { name: /Message to Jarvis/ }).fill("Make the weekly report");
    await page.getByRole("button", { name: "Send" }).click();
    await page.waitForURL(/#\/t\//);
    await page.getByText("On it.", { exact: false }).first().waitFor();
  });

  await step("asks for approval, notifies the desktop app, and continues once allowed", async () => {
    const card = page.getByRole("article", { name: /Run: npm test/ }).first();
    await card.waitFor();
    await card.getByRole("button", { name: "Allow", exact: true }).click();
    await page.getByText("Tests pass.", { exact: false }).first().waitFor();
    const calls = await page.evaluate(() => window.__bridgeCalls);
    assert.ok(calls.some(([name, n]) => name === "notify" && /Approval needed/.test(n.title)), "no approval notification");
    assert.ok(calls.some(([name, n]) => name === "setPendingApprovals" && n > 0), "badge never raised");
  });

  await step("finishes, lowers the badge and announces the result", async () => {
    await page.getByText("Done.", { exact: false }).first().waitFor();
    await page.waitForFunction(() => window.__bridgeCalls.some(([n, a]) => n === "notify" && a.title.startsWith("Done:")));
    const calls = await page.evaluate(() => window.__bridgeCalls.filter(([n]) => n === "setPendingApprovals").map(([, c]) => c));
    // The seed has other pending approvals; ours must have come off the count.
    assert.equal(calls.at(-1), Math.max(...calls) - 1);
  });

  await step("shows the live artifact the task produced", async () => {
    await page.getByRole("button", { name: /Engineering report \(live\)/ }).first().click();
    await page.getByRole("region", { name: "Engineering report (live)" }).getByRole("heading").first().waitFor();
  });
}

const mock = await startMock();
const browser = await chromium.launch();
let failed = false;
try {
  const ctx = await withDesktopBridge(await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" }));
  ctx.setDefaultTimeout(TIMEOUT_MS);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  console.log("smoke:");
  await main(page, mock.baseUrl);
  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  console.log("smoke: passed");
} catch (error) {
  failed = true;
  console.error("smoke: FAILED\n", error);
} finally {
  await browser.close();
  mock.stop();
}
process.exitCode = failed ? 1 : 0;
