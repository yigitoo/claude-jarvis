// End-to-end voice conversation against the mock daemon, on a phone: talk -> ask task ->
// stream -> spoken reply (Kokoro WAVs through Web Audio for English, speechSynthesis for
// Turkish) -> the thread continues -> tapping the pill while Jarvis talks silences it.
// Usage: npm run build && node test/e2e/voice.mjs
import assert from "node:assert/strict";
import { chromium, devices, pairedContext, startMock } from "./harness.mjs";
import { countWebAudio, fakeRecognizer, fakeSpeechSynthesis, useWebSpeech } from "./voiceFakes.mjs";

const TIMEOUT_MS = 20_000;

async function step(name, run) {
  const started = Date.now();
  await run();
  console.log(`  ok  ${name} (${Date.now() - started} ms)`);
}

async function phone(browser, baseUrl, settings) {
  const ctx = await pairedContext(browser, { ...devices["iPhone 15"] }, settings);
  ctx.setDefaultTimeout(TIMEOUT_MS);
  await useWebSpeech(ctx);
  await ctx.addInitScript(fakeRecognizer);
  await ctx.addInitScript(fakeSpeechSynthesis);
  await ctx.addInitScript(countWebAudio);
  // Every phase the pill shows, in order.
  await ctx.addInitScript(() => {
    window.__pillModes = [];
    new MutationObserver(() => {
      const mode = document.querySelector(".jv-pill")?.getAttribute("data-mode");
      if (mode && window.__pillModes.at(-1) !== mode) window.__pillModes.push(mode);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-mode"] });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const tasks = [];
  const tts = [];
  page.on("request", (r) => {
    if (r.method() !== "POST") return;
    if (r.url().endsWith("/v1/tasks")) tasks.push(r.postDataJSON());
    if (r.url().endsWith("/v1/speech/tts")) tts.push(r.postDataJSON());
  });
  return { ctx, page, errors, tasks, tts };
}

/** Says `words` through the composer's "Talk to Jarvis", then taps the pill to send. */
async function talk(page, words) {
  await page.evaluate((t) => (window.__transcript = t), words);
  await page.getByRole("button", { name: "Talk to Jarvis" }).first().tap();
  await page.getByText(words).waitFor();
  await page.getByRole("button", { name: /Jarvis is listening/ }).tap();
}

async function english(browser, baseUrl) {
  const t = await phone(browser, baseUrl, { speakReplies: "kokoro", voiceLang: "en-US", kokoroVoice: "bm_fable", speechRate: 1.15 });
  const { page } = t;
  await page.goto(`${baseUrl}/#/`);

  await step("a spoken question becomes a read-only ask task from voice", async () => {
    await talk(page, "What changed in the daemon yesterday?");
    await page.waitForURL(/#\/t\//);
    assert.equal(t.tasks.length, 1);
    assert.equal(t.tasks[0].mode, "ask");
    assert.equal(t.tasks[0].source, "voice");
    assert.equal(t.tasks[0].continueTaskId, undefined);
  });

  await step("the reply is spoken by Kokoro, sentence by sentence, through Web Audio", async () => {
    await page.getByRole("button", { name: /Jarvis is speaking/ }).waitFor();
    await page.waitForFunction(() => window.__wavsStarted >= 2);
    assert.deepEqual(t.tts.map((r) => r.text), ["Done.", "The change is small and covered by a test; details are in the timeline above."]);
    assert.ok(t.tts.every((r) => r.lang === "en-US" && r.voice === "bm_fable" && r.speed === 1.15), JSON.stringify(t.tts));
    const spoken = await page.evaluate(() => window.__spoken);
    assert.deepEqual(spoken, [], "speechSynthesis was used although Kokoro could speak English");
    await page.getByRole("button", { name: /Jarvis is speaking/ }).waitFor({ state: "detached" });
  });

  await step("the next spoken turn continues the thread; work is asked for explicitly", async () => {
    const first = page.url().split("/t/")[1];
    await talk(page, "Fix the flaky timer test");
    await page.waitForFunction((id) => !location.hash.endsWith(id), first);
    assert.equal(t.tasks.length, 2);
    assert.equal(t.tasks[1].continueTaskId, first);
    assert.equal(t.tasks[1].mode, "build");
  });

  await step("tapping the pill while Jarvis talks stops the audio and the queue at once", async () => {
    // Build mode asks for approval first.
    const card = page.getByRole("article", { name: /Run: npm test/ }).first();
    await card.getByRole("button", { name: "Allow", exact: true }).click();
    await page.getByRole("button", { name: /Jarvis is speaking/ }).waitFor();
    await page.waitForFunction(() => window.__wavsStarted >= 3);
    const before = t.tts.length;
    await page.getByRole("button", { name: /Jarvis is speaking/ }).tap();
    await page.getByRole("button", { name: /Jarvis is speaking/ }).waitFor({ state: "detached" });
    assert.ok((await page.evaluate(() => window.__wavsStopped)) >= 1, "the playing WAV was not stopped");
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => window.__wavsStarted), 3, "audio kept playing after the stop");
    assert.ok(t.tts.length <= before + 1, "requests continued after the stop");
  });

  assert.deepEqual(t.errors, [], `page errors: ${t.errors.join("; ")}`);
  await t.ctx.close();
}

async function turkish(browser, baseUrl) {
  const t = await phone(browser, baseUrl, { speakReplies: "kokoro", voiceLang: "tr-TR" });
  const { page } = t;
  await page.goto(`${baseUrl}/#/`);

  await step("Turkish is spoken with speechSynthesis in tr-TR with the best Turkish voice, not Kokoro", async () => {
    await talk(page, "Dün ne değişti?");
    await page.waitForURL(/#\/t\//);
    assert.equal(t.tasks[0].mode, "ask");
    await page.getByRole("button", { name: /Jarvis is speaking/ }).waitFor();
    await page.waitForFunction(() => window.__spoken.length >= 2);
    const spoken = await page.evaluate(() => window.__spoken);
    assert.deepEqual(spoken.map((s) => s.lang), ["tr-TR", "tr-TR"]);
    assert.equal(spoken[0].voice, "Yelda (Enhanced)");
    assert.deepEqual(t.tts, [], "Kokoro was asked for Turkish");
    await page.getByRole("button", { name: /Jarvis is speaking/ }).waitFor({ state: "detached" });
  });

  assert.deepEqual(t.errors, [], `page errors: ${t.errors.join("; ")}`);
  await t.ctx.close();
}

async function silent(browser, baseUrl) {
  const t = await phone(browser, baseUrl, { speakReplies: "off", voiceLang: "en-US" });
  const { page } = t;
  await page.goto(`${baseUrl}/#/`);
  await step("with replies off Jarvis stays silent", async () => {
    await talk(page, "What changed yesterday?");
    await page.waitForURL(/#\/t\//);
    await page.getByText("Done.", { exact: false }).first().waitFor();
    // Thinking ends in the brief "done" wipe, never in "replying".
    await page.locator(".jv-pill").waitFor({ state: "detached" });
    assert.ok(!(await page.evaluate(() => window.__pillModes)).includes("replying"), "the pill showed replying");
    assert.deepEqual(await page.evaluate(() => window.__spoken), []);
    assert.deepEqual(t.tts, []);
  });
  await t.ctx.close();
}

const mock = await startMock();
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
let failed = false;
try {
  console.log("voice:");
  await english(browser, mock.baseUrl);
  await turkish(browser, mock.baseUrl);
  await silent(browser, mock.baseUrl);
  console.log("voice: passed");
} catch (error) {
  failed = true;
  console.error("voice: FAILED\n", error);
} finally {
  await browser.close();
  mock.stop();
}
process.exitCode = failed ? 1 : 0;
