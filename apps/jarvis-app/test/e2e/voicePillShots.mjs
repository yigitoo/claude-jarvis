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
    // Harmonics of a ~180 Hz voice under two formant humps, with a little frame-to-frame jitter.
    const t = performance.now();
    for (let i = 0; i < bins.length; i++) {
      const harmonic = 0.55 + 0.45 * Math.cos((i * Math.PI) / 1.9);
      const formants = 0.9 * Math.exp(-(((i - 6) / 5) ** 2)) + 0.6 * Math.exp(-(((i - 22) / 7) ** 2)) + 0.25;
      const jitter = 0.85 + 0.15 * Math.sin(t / 70 + i * 2.3);
      bins[i] = Math.min(255, 255 * Math.min(1, formants) * harmonic * jitter * Math.exp(-i / 60));
    }
  };
  // Chromium ships an unprefixed SpeechRecognition that can't work headless; replace both.
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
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
  await page.getByRole("button", { name: "Dictate" }).first().tap();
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
