// Voice pill screenshots: the desktop pill window (/voice) in each state, and the in-page pill
// on a phone. Speech and the mic are faked in the page, so the real level pipeline is drawn.
import { join } from "node:path";
import { devices, pairedContext, withDesktopBridge } from "./harness.mjs";

const SETTLE_MS = 1200;
/** A desktop-like backdrop behind the transparent pill window, so its edge can be judged. */
const BACKDROP = "#2c2c2e";

/**
 * getUserMedia returns a synthetic voice: a buzzy 140 Hz source through a syllable envelope
 * (about 4.5 a second, with breaths) while window.__voice is true, and a quiet room otherwise.
 * It runs through the app's real capture graph (AudioWorklet meter -> auto level -> scope).
 */
function fakeMicAndSpeech() {
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext();
    const source = Object.assign(ctx.createOscillator(), { type: "sawtooth" });
    source.frequency.value = 140;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const out = ctx.createMediaStreamDestination();
    source.connect(gain).connect(out);
    source.start();
    void ctx.resume();
    const t0 = performance.now();
    setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      const phrase = t % 2.4;
      const syllable = phrase < 1.7 ? Math.max(0, Math.sin(Math.PI * 2 * 4.5 * t)) ** 1.5 : 0;
      gain.gain.setTargetAtTime(window.__voice ? 0.004 + 0.12 * syllable : 0.002, ctx.currentTime, 0.01);
    }, 10);
    return out.stream;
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

/** The native pill window's size (apps/jarvis-desktop voice_pill.rs SIZE). */
const WINDOW = { width: 168, height: 56 };
/** Done is a 0.3 s wipe; the screenshot itself takes a moment, so ask early to catch it mid-wipe. */
const MID_WIPE_MS = 20;

/** Tells the pill window the voice state changed, as the desktop app does. */
const sendState = (page, state) => page.evaluate((s) => window.dispatchEvent(new CustomEvent("jarvis-desktop:voice-state", { detail: { state: s } })), state);

async function shootWindow(browser, baseUrl, out, [name, voiceState, speaking, then]) {
  const ctx = await browser.newContext({ viewport: WINDOW, deviceScaleFactor: 2, ...motion });
  await withDesktopBridge(ctx, "voice", { voiceState });
  await ctx.addInitScript(fakeMicAndSpeech);
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/voice`);
  await page.addStyleTag({ content: `html, body { background: ${BACKDROP} !important; }` });
  await page.evaluate((on) => (window.__voice = on), speaking);
  await page.waitForTimeout(SETTLE_MS);
  if (then) {
    await sendState(page, then.state);
    await page.waitForTimeout(then.afterMs);
  }
  await page.screenshot({ path: join(out, `app-voice-pill-${name}.png`) });
  await ctx.close();
}

const TRANSCRIPT = "Summarize yesterday's commits and open a PR for the docs fix";

/**
 * Full voice mode on a phone: "Talk to Jarvis" turns the composer into the large pill and the
 * transcript. The computer's speech-to-text reports "not ready" here, so the Web Speech
 * fallback runs and its live words can be shown (the daemon engine has no partials).
 */
async function shootPhone(browser, baseUrl, out, scheme) {
  const ctx = await pairedContext(browser, { ...devices["iPhone 15"], deviceScaleFactor: 2, ...motion, colorScheme: scheme });
  await ctx.route("**/v1/speech/status", (route) => route.fulfill({ json: { enabled: true, ready: false, engine: null, engines: [], models: [] } }));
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
    ["transcribing", "transcribing", false],
    ["thinking", "thinking", false],
    ["replying", "replying", false],
    ["done", "thinking", false, { state: "done", afterMs: MID_WIPE_MS }],
    ["failed", "listening", true, { state: "failed", afterMs: SETTLE_MS }],
  ];
  for (const s of states) await shootWindow(browser, baseUrl, out, s);
  for (const scheme of ["dark", "light"]) await shootPhone(browser, baseUrl, out, scheme);
}
