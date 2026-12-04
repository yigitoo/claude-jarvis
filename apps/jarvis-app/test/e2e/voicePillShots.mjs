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
    // Speech at arm's length in dB: falling ~0.5 dB per bin, two formant bumps, some jitter;
    // mapped to bytes the way the analyser does (-90..-25 dB -> 0..255).
    const t = performance.now();
    for (let i = 0; i < bins.length; i++) {
      const formants = 7 * Math.exp(-(((i - 6) / 4) ** 2)) + 5 * Math.exp(-(((i - 24) / 6) ** 2));
      const jitter = 4 * Math.sin(t / 70 + i * 2.3) + 3 * Math.sin(i * 7.1);
      const db = -36 - 0.5 * i + formants + jitter;
      bins[i] = Math.max(0, Math.min(255, ((db + 90) / 65) * 255));
    }
  };
  // Chromium ships an unprefixed SpeechRecognition that can't work headless; replace both.
  // While window.__transcript is set, the recognizer reports it as interim (not final) words.
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() {
      setTimeout(() => this.onstart?.(), 10);
      setTimeout(() => {
        const text = window.__transcript;
        if (text) this.onresult?.({ resultIndex: 0, results: { length: 1, 0: { isFinal: false, length: 1, 0: { transcript: text } } } });
      }, 40);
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

const TRANSCRIPT = "Summarize yesterday's commits and open a PR for the docs fix";

/** Full voice mode on a phone: "Talk to Jarvis" turns the composer into the pill + transcript. */
async function shootPhone(browser, baseUrl, out, scheme) {
  const ctx = await pairedContext(browser, { ...devices["iPhone 15"], deviceScaleFactor: 2, ...motion, colorScheme: scheme });
  await ctx.addInitScript(fakeMicAndSpeech);
  await ctx.addInitScript((t) => (window.__transcript = t), TRANSCRIPT);
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/#/`);
  await page.getByRole("button", { name: "Talk to Jarvis" }).first().tap();
  await page.evaluate(() => (window.__voice = true));
  await page.getByRole("button", { name: /Jarvis is listening/ }).waitFor();
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(out, `app-voice-pill-phone-${scheme}.png`) });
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
  for (const scheme of ["dark", "light"]) await shootPhone(browser, baseUrl, out, scheme);
}
