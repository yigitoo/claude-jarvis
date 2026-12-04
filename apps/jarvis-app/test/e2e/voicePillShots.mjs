// Voice pill screenshots: the desktop pill window (/voice) in each state, and the in-page pill
// on a phone. Speech and the mic are faked in the page, so the real level pipeline is drawn.
import { join } from "node:path";
import { devices, pairedContext, withDesktopBridge } from "./harness.mjs";

const SETTLE_MS = 700;
/** A desktop-like backdrop behind the transparent pill window, so its edge can be judged. */
const BACKDROP = "#2c2c2e";

/**
 * getUserMedia returns a silent stream; the analyser reports a speech-like spectrum (loud low
 * bands, a moving wobble) while window.__voice is true and silence otherwise.
 */
function fakeMicAndSpeech() {
  navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  AnalyserNode.prototype.getByteFrequencyData = function (bins) {
    if (!window.__voice) return bins.fill(0);
    const t = performance.now();
    for (let i = 0; i < bins.length; i++) bins[i] = Math.max(0, Math.min(255, 238 - i * 3.4 + 22 * Math.sin(t / 85 + i * 0.9)));
  };
  window.webkitSpeechRecognition = class {
    start() {
      setTimeout(() => this.onstart?.(), 10);
    }
    stop() {
      setTimeout(() => this.onend?.(), 10);
    }
    abort() {
      this.stop();
    }
  };
}

const motion = { reducedMotion: "no-preference", colorScheme: "dark" };

async function shootWindow(browser, baseUrl, out, [name, voiceState, speaking]) {
  const ctx = await browser.newContext({ viewport: { width: 300, height: 96 }, deviceScaleFactor: 2, ...motion });
  await withDesktopBridge(ctx, "voice", { voiceState });
  await ctx.addInitScript(fakeMicAndSpeech);
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/voice`);
  await page.addStyleTag({ content: `html, body { background: ${BACKDROP} !important; }` });
  await page.evaluate((on) => (window.__voice = on), speaking);
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(out, `app-voice-pill-${name}.png`) });
  await ctx.close();
}

async function shootPhone(browser, baseUrl, out) {
  const ctx = await pairedContext(browser, { ...devices["iPhone 15"], ...motion });
  await ctx.addInitScript(fakeMicAndSpeech);
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/#/`);
  await page.getByRole("button", { name: "Dictate" }).first().click();
  await page.evaluate(() => (window.__voice = true));
  await page.getByRole("button", { name: /Jarvis is listening/ }).waitFor();
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(out, "app-voice-pill-phone-dark.png") });
  await ctx.close();
}

export async function shootVoicePill(browser, baseUrl, out) {
  const states = [
    ["idle", "listening", false],
    ["speaking", "listening", true],
    ["thinking", "thinking", false],
    ["replying", "replying", false],
  ];
  for (const s of states) await shootWindow(browser, baseUrl, out, s);
  await shootPhone(browser, baseUrl, out);
}
