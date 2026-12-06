import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { SpeechEngineStatus } from "@superskill/protocol";
import { ConfigSchema } from "../src/config/schema.js";
import { ModelCatalog } from "../src/speech/catalog.js";
import { isLikelyHallucination } from "../src/speech/hallucination.js";
import { ModelStore } from "../src/speech/model-store.js";
import { HexEngine } from "../src/speech/providers/hex.js";
import { ParakeetEngine } from "../src/speech/providers/parakeet.js";
import { SpeechService } from "../src/speech/speech-service.js";
import type { EngineTranscript, SpeechEngine } from "../src/speech/types.js";
import { silenceWav, tmpDir } from "./helpers.js";

const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach((c) => c()));

describe("isLikelyHallucination", () => {
  it("catches whisper's stock phrases for silence, in Turkish and English", () => {
    for (const t of ["Altyazı M.K.", " altyazi mk", "Abone olmayı unutmayın!", "İzlediğiniz için teşekkürler.", "Thanks for watching!", "Thank you.", "you"]) {
      expect(isLikelyHallucination(t), t).toBe(true);
    }
  });

  it("catches bracketed tags with no words", () => {
    for (const t of ["[BLANK_AUDIO]", "(music)", "*laughs*", "♪ ♪", "[Müzik]"]) expect(isLikelyHallucination(t), t).toBe(true);
  });

  it("catches the vocabulary prompt read back", () => {
    const prompt = "Jarvis, claude-jarvis, superskill";
    expect(isLikelyHallucination("Jarvis, claude-jarvis.", prompt)).toBe(true);
    expect(isLikelyHallucination("Jarvis claude jarvis superskill", prompt)).toBe(true);
  });

  it("keeps real requests, including ones that use the vocabulary", () => {
    const prompt = "Jarvis, claude-jarvis";
    for (const t of ["Jarvis, testleri çalıştır", "Thank you, now open the claude-jarvis repo", "Spotify'ı aç", "Jarvis"]) {
      expect(isLikelyHallucination(t, prompt), t).toBe(false);
    }
    expect(isLikelyHallucination("")).toBe(false);
  });
});

class Says implements SpeechEngine {
  readonly id = "whisper-server" as const;
  constructor(private readonly text: string) {}
  async status(): Promise<SpeechEngineStatus> {
    return { id: this.id, available: true, state: "ready" };
  }
  async transcribe(): Promise<EngineTranscript> {
    return { text: this.text, language: "tr" };
  }
  async dispose(): Promise<void> {}
}

function service(text: string) {
  const t = tmpDir("jarvis-halluc-");
  cleanups.push(t.cleanup);
  const cfg = ConfigSchema.parse({ speech: { enabled: true } }).speech;
  return new SpeechService({
    config: () => cfg,
    store: new ModelStore(join(t.dir, "models"), new ModelCatalog([])),
    whisper: new Says(text),
    hex: new HexEngine({ enabled: () => false, model: () => "parakeet_v3", discoveryPath: () => join(t.dir, "none.json") }),
    parakeet: new ParakeetEngine({ enabled: () => false, binary: () => null, model: () => ({ id: "none", path: null, languages: [] }) }),
    vocabulary: () => ({ terms: [], workspaces: ["claude-jarvis"], projects: [], agents: [] }),
  });
}

describe("SpeechService transcription", () => {
  it("returns no text for noise decoded as a stock phrase, so nothing is sent as a request", async () => {
    expect((await service("Altyazı M.K.").transcribe(silenceWav(), {})).text).toBe("");
    expect((await service("Jarvis, claude-jarvis").transcribe(silenceWav(), {})).text).toBe("");
  });

  it("passes real speech through", async () => {
    expect((await service("Jarvis, testleri çalıştır").transcribe(silenceWav(), {})).text).toBe("Jarvis, testleri çalıştır");
  });
});
