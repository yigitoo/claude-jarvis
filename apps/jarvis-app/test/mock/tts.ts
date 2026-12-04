import { TtsRequestSchema, TtsStatusSchema, ttsRoutes, ttsSupportsLanguage, type TtsStatus } from "@superskill/protocol";
import { compileRoutes, json, problem, type Ctx } from "./http.ts";
import type { MockState } from "./state.ts";

/**
 * The daemon's speech out (Kokoro), mocked. Its routes live in the protocol's separate
 * `ttsRoutes` table. MOCK_TTS picks the provider: "kokoro" (default; ready, no Turkish, like the
 * real one), "browser" (the daemon default: the app uses speechSynthesis), "off", or "starting"
 * (Kokoro chosen but not ready). Each sentence comes back as a short tone WAV whose length follows
 * the text, so the app's queue, prefetch and Web Audio meter run for real.
 */
type TtsRouteName = keyof typeof ttsRoutes;
type Handler = (s: MockState, ctx: Ctx) => void;

export type MockTts = "kokoro" | "browser" | "off" | "starting";

const LANGUAGES = ["en", "en-US", "en-GB", "es", "fr", "hi", "it", "pt", "pt-BR", "ja", "zh"];
const VOICES = ["af_heart", "af_bella", "am_michael", "am_adam", "bf_emma", "bf_isabella", "bm_george", "bm_fable", "bm_lewis", "bm_daniel", "ef_dora", "em_alex", "ff_siwis"];
const SAMPLE_RATE = 24_000;
const MS_PER_CHAR = 55;
const MAX_MS = 6_000;

export function ttsStatus(mode: MockTts): TtsStatus {
  const base = { voice: "bm_george", speed: 1 };
  if (mode === "browser" || mode === "off") {
    return {
      ...base, provider: mode, ready: false, engine: null, state: "disabled", languages: [], voices: [],
      detail: mode === "off" ? 'speech.tts.provider is "off": no speech out.' : 'speech.tts.provider is "browser": the app speaks with the Web Speech API (speechSynthesis).',
      ...(mode === "browser" ? { hint: 'Set speech.tts.provider to "kokoro-mlx" in config.json to let the daemon speak with Kokoro (Apple Silicon).' } : {}),
    };
  }
  if (mode === "starting") return { ...base, provider: "kokoro-mlx", ready: false, engine: null, state: "unavailable", languages: [], voices: VOICES, detail: "mlx-audio not found", hint: "uv tool install mlx-audio" };
  return { ...base, provider: "kokoro-mlx", ready: true, engine: "kokoro-mlx", state: "ready", languages: LANGUAGES, voices: VOICES, detail: "Kokoro-82M (mlx-community/Kokoro-82M-bf16)" };
}

/** A mono 16-bit WAV: a soft voiced buzz with a syllable envelope, `ms` long. */
export function toneWav(ms: number): Buffer {
  const n = Math.round((SAMPLE_RATE * ms) / 1000);
  const out = Buffer.alloc(44 + n * 2);
  out.write("RIFF", 0, "ascii");
  out.writeUInt32LE(36 + n * 2, 4);
  out.write("WAVEfmt ", 8, "ascii");
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SAMPLE_RATE, 24);
  out.writeUInt32LE(SAMPLE_RATE * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36, "ascii");
  out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const syllable = Math.max(0, Math.sin(Math.PI * 2 * 4 * t)) ** 1.5;
    const fade = Math.min(1, t / 0.02, (n - i) / SAMPLE_RATE / 0.02);
    const v = 0.25 * syllable * fade * (Math.sin(Math.PI * 2 * 130 * t) + 0.4 * Math.sin(Math.PI * 2 * 260 * t));
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2);
  }
  return out;
}

const handlers: Record<TtsRouteName, Handler> = {
  ttsStatus: (s, c) => json(c, TtsStatusSchema, ttsStatus(s.tts)),
  synthesize: (s, c) => {
    const status = ttsStatus(s.tts);
    if (status.provider !== "kokoro-mlx" || !status.ready) return problem(c, 503, "Speech out is not available", "tts_unavailable", status.detail);
    const parsed = TtsRequestSchema.safeParse(c.body);
    if (!parsed.success) return problem(c, 400, "Bad request", "bad_request", parsed.error.issues[0]?.message);
    const req = parsed.data;
    if (req.lang && !ttsSupportsLanguage(status, req.lang)) return problem(c, 422, "Kokoro doesn't speak this language", "tts_language_unsupported", `No Kokoro voice for "${req.lang}"`);
    s.ttsRequests.push(req);
    const wav = toneWav(Math.min(MAX_MS, 250 + req.text.length * MS_PER_CHAR / (req.speed ?? 1)));
    c.res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": wav.length });
    c.res.end(wav);
  },
};

export const ttsTable = compileRoutes(ttsRoutes, handlers);
