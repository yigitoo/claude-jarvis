import type { TtsStatus } from "@superskill/protocol";
import type { ConfigStore } from "../../config/config.js";
import { createKokoroSynth, type SpeechOverrides } from "../create.js";
import { TtsService } from "./tts-service.js";

/**
 * For `jarvis setup` (and doctor): what Kokoro would report if it were switched on, without
 * changing config.json. `ready` true means enableKokoroTts() will give the user a working voice.
 */
export async function checkKokoroTts(config: ConfigStore, o: SpeechOverrides = {}): Promise<TtsStatus> {
  const cfg = () => ({ ...config.get().speech.tts, provider: "kokoro-mlx" as const });
  const service = new TtsService(cfg, createKokoroSynth(config, () => true, o));
  try {
    return await service.status();
  } finally {
    await service.dispose();
  }
}

/** Switches speech out to Kokoro (optionally with a voice and speed). Languages Kokoro lacks still use the browser. */
export function enableKokoroTts(config: ConfigStore, choice: { voice?: string; speed?: number } = {}): void {
  config.update((c) => {
    c.speech.tts.provider = "kokoro-mlx";
    if (choice.voice) c.speech.tts.voice = choice.voice;
    if (choice.speed !== undefined) c.speech.tts.speed = choice.speed;
  });
}
