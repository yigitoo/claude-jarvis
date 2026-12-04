// Speech-out screenshots (phone, dark, deviceScaleFactor 2): Settings > Voice with Kokoro ready
// and chosen, with Kokoro not set up on the computer, and the replying pill while a Kokoro WAV
// plays through Web Audio (its scope follows the real output level).
import { join } from "node:path";
import { devices, pairedContext } from "./harness.mjs";
import { fakeRecognizer, fakeSpeechSynthesis, useWebSpeech } from "./voiceFakes.mjs";

const SETTLE_MS = 900;
const phone = { ...devices["iPhone 15"], deviceScaleFactor: 2, colorScheme: "dark" };

const BROWSER_ONLY = {
  provider: "browser", ready: false, engine: null, state: "disabled", voice: "bm_george", speed: 1, languages: [], voices: [],
  detail: 'speech.tts.provider is "browser": the app speaks with the Web Speech API (speechSynthesis).',
  hint: 'Set speech.tts.provider to "kokoro-mlx" in config.json to let the daemon speak with Kokoro (Apple Silicon).',
};

async function shootSettings(browser, baseUrl, out, name, settings, status) {
  const ctx = await pairedContext(browser, { ...phone, reducedMotion: "reduce" }, settings);
  await ctx.addInitScript(fakeSpeechSynthesis);
  if (status) await ctx.route("**/v1/speech/tts/status", (route) => route.fulfill({ json: status }));
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/#/settings`);
  await page.getByRole("radiogroup", { name: "Speak replies" }).waitFor();
  await page.getByText(/Ready\.|Off on your computer/).first().waitFor();
  // Two frames: the top of Settings > Voice, then the speech-out rows.
  await page.getByRole("region", { name: "Voice" }).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(out, `app-voice-tts-${name}.png`) });
  await page.getByText("Speak replies", { exact: true }).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(out, `app-voice-tts-${name}-replies.png`) });
  await ctx.close();
}

async function shootReplying(browser, baseUrl, out) {
  const ctx = await pairedContext(browser, { ...phone, reducedMotion: "no-preference" }, { speakReplies: "kokoro", voiceLang: "en-US" });
  await useWebSpeech(ctx);
  await ctx.addInitScript(fakeRecognizer);
  await ctx.addInitScript(fakeSpeechSynthesis);
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/#/`);
  await page.evaluate(() => (window.__transcript = "What changed in the daemon yesterday?"));
  await page.getByRole("button", { name: "Talk to Jarvis" }).first().tap();
  await page.getByText("What changed in the daemon yesterday?").waitFor();
  await page.getByRole("button", { name: /Jarvis is listening/ }).tap();
  // The second, longer sentence: mid-syllable, so the scope shows the voice.
  await page.getByRole("button", { name: /Jarvis is speaking/ }).waitFor();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(out, "app-voice-tts-replying-phone-dark.png") });
  await ctx.close();
}

export async function shootTts(browser, baseUrl, out) {
  await shootSettings(browser, baseUrl, out, "settings-phone-dark", { speakReplies: "kokoro", voiceLang: "tr-TR", speechRate: 1 });
  await shootSettings(browser, baseUrl, out, "settings-browser-phone-dark", { speakReplies: "browser", voiceLang: "tr-TR", speechRate: 1 }, BROWSER_ONLY);
  await shootReplying(browser, baseUrl, out);
}
