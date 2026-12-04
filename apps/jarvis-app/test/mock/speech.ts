import { SPEECH_UPLOAD_MAX_BYTES, SpeechStatusSchema, TranscriptionResultSchema, speechRoutes, type SpeechStatus } from "@superskill/protocol";
import { compileRoutes, json, problem, type Ctx } from "./http.ts";
import type { MockState } from "./state.ts";

/**
 * The daemon's local speech-to-text, mocked. Its routes live in the protocol's separate
 * `speechRoutes` table, so they are compiled here rather than in routes.ts.
 * MOCK_SPEECH=off makes the engine "not ready" (the app falls back to Web Speech);
 * MOCK_TRANSCRIPT sets what every recording "says".
 */
type SpeechRouteName = keyof typeof speechRoutes;
type Handler = (s: MockState, ctx: Ctx) => void;

const WAV_HEADER_BYTES = 44;
const BYTES_PER_MS = 32; // 16 kHz mono 16-bit
const TRANSCRIPT = process.env.MOCK_TRANSCRIPT ?? "Summarize yesterday's commits and open a PR for the docs fix";

export function speechStatus(ready: boolean): SpeechStatus {
  return {
    enabled: true,
    ready,
    engine: ready ? "whisper-server" : null,
    engines: [{ id: "whisper-server", available: ready, state: ready ? "ready" : "stopped", ...(ready ? {} : { detail: "whisper-server not found" }) }],
    models: [
      { id: "large-v3-turbo-q5_0", name: "Whisper large-v3 turbo (q5_0)", kind: "whisper", bytes: 574_041_195, license: "MIT", languages: ["en", "tr"], multilingual: true, installed: ready, verified: ready, selected: true },
    ],
    ...(ready ? {} : { hint: "brew install whisper-cpp" }),
  };
}

const isWav = (b: Buffer) => b.length >= WAV_HEADER_BYTES && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WAVE";

const handlers: Record<SpeechRouteName, Handler> = {
  speechStatus: (s, c) => json(c, SpeechStatusSchema, speechStatus(s.speechReady)),
  transcribe: (s, c) => {
    if (!s.speechReady) return problem(c, 503, "Speech-to-text is not ready", "speech_unavailable");
    const body = c.body;
    if (!Buffer.isBuffer(body) || !isWav(body)) return problem(c, 415, "Send the recording as audio/wav", "unsupported_audio");
    if (body.length > SPEECH_UPLOAD_MAX_BYTES) return problem(c, 413, "Recording too long", "payload_too_large");
    const language = c.url.searchParams.get("language");
    json(c, TranscriptionResultSchema, { text: TRANSCRIPT, language: language && language !== "auto" ? language : "en", durationMs: Math.round((body.length - WAV_HEADER_BYTES) / BYTES_PER_MS), engine: "whisper-server" });
  },
  downloadSpeechModel: (_s, c) => problem(c, 409, "Nothing to download in the mock", "conflict"),
};

export const speechTable = compileRoutes(speechRoutes, handlers);
