import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TtsStatus } from "@superskill/protocol";
import { ApiError } from "../../../shared/api/errors";
import { DEFAULT_SETTINGS, type Settings } from "../../settings/store";
import type { VoiceEvent } from "../voiceMode";
import { createSpeaker, type SpeakerDeps } from "./speaker";

const kokoro: TtsStatus = { provider: "kokoro-mlx", ready: true, engine: "kokoro-mlx", state: "ready", voice: "bm_george", speed: 1, languages: ["en"], voices: ["bm_george"] };
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(settings: Partial<Settings> = {}) {
  const events: VoiceEvent["type"][] = [];
  const log: string[] = [];
  let finishPlay: (() => void) | null = null;
  const deps = {
    settings: () => ({ ...DEFAULT_SETTINGS, ...settings }),
    ttsStatus: vi.fn(async () => kokoro),
    synthesize: vi.fn(async (req: { text: string }) => {
      log.push(`fetch ${req.text}`);
      return new ArrayBuffer(8);
    }),
    playWav: vi.fn(
      (_b: ArrayBuffer, signal: AbortSignal) =>
        new Promise<void>((resolve) => {
          log.push("play");
          finishPlay = resolve;
          signal.addEventListener("abort", () => resolve());
        }),
    ),
    speakSentence: vi.fn(async (text: string, o: { lang: string; voiceUri?: string | null; rate: number }, _signal: AbortSignal) => {
      log.push(`browser ${text} ${o.lang} ${o.voiceUri ?? "auto"} ${o.rate}`);
    }),
    cancelBrowserSpeech: vi.fn(),
    dispatch: (e: VoiceEvent) => events.push(e.type),
  } satisfies SpeakerDeps;
  return { speaker: createSpeaker(deps), deps, events, log, finish: () => finishPlay?.() };
}

describe("speaker", () => {
  beforeEach(() => vi.clearAllMocks());

  it("goes to replying at once, speaks Turkish with the chosen browser voice, then ends", async () => {
    const t = setup({ speakReplies: "kokoro", browserVoices: { tr: "uri:yelda" }, speechRate: 1.15 });
    const done = t.speaker.speak("Merhaba. Testler geçti.", "tr-TR");
    expect(t.events).toEqual(["speak-start"]);
    expect(await done).toBe("browser");
    expect(t.deps.synthesize).not.toHaveBeenCalled();
    expect(t.log).toEqual(["browser Merhaba. tr-TR uri:yelda 1.15", "browser Testler geçti. tr-TR uri:yelda 1.15"]);
    expect(t.events).toEqual(["speak-start", "speak-end"]);
  });

  it("asks Kokoro for English with the chosen voice and speed", async () => {
    const t = setup({ speakReplies: "kokoro", kokoroVoice: "bm_fable", speechRate: 1.3 });
    const done = t.speaker.speak("Good evening.", "en-US");
    await flush();
    t.finish();
    expect(await done).toBe("kokoro");
    expect(t.deps.synthesize).toHaveBeenCalledWith({ text: "Good evening.", lang: "en-US", speed: 1.3, voice: "bm_fable" }, expect.any(AbortSignal));
  });

  it("falls back to speechSynthesis when Kokoro answers 422", async () => {
    const t = setup({ speakReplies: "kokoro" });
    t.deps.synthesize.mockRejectedValue(new ApiError("http", "unsupported", 422));
    await t.speaker.speak("One. Two.", "en-US");
    expect(t.deps.synthesize).toHaveBeenCalledTimes(1);
    expect(t.deps.speakSentence).toHaveBeenCalledTimes(2);
  });

  it("stays silent when replies are off, unless the user asked to hear it", async () => {
    const t = setup({ speakReplies: "off" });
    expect(await t.speaker.speak("Hello.", "en-US")).toBe("off");
    expect(t.events).toEqual([]);
    expect(await t.speaker.speak("Hello.", "en-US", { explicit: true })).toBe("browser");
    expect(t.deps.speakSentence).toHaveBeenCalledTimes(1);
  });

  it("barge-in: cancel drops the queue and stops the audio immediately", async () => {
    const t = setup({ speakReplies: "kokoro" });
    const done = t.speaker.speak("One. Two. Three.", "en-US");
    await flush();
    expect(t.log).toEqual(["fetch One.", "fetch Two.", "play"]);
    expect(t.speaker.speaking).toBe(true);
    t.speaker.cancel();
    expect(t.deps.cancelBrowserSpeech).toHaveBeenCalled();
    expect(t.events).toEqual(["speak-start", "speak-end"]);
    expect(t.speaker.speaking).toBe(false);
    await done;
    await flush();
    // Nothing after the cancel: no third fetch, no second play, no extra speak-end.
    expect(t.log).toEqual(["fetch One.", "fetch Two.", "play"]);
    expect(t.events).toEqual(["speak-start", "speak-end"]);
  });

  it("a new reply replaces the one playing", async () => {
    const t = setup({ speakReplies: "browser" });
    t.deps.speakSentence.mockImplementationOnce((_t: string, _o: unknown, signal: AbortSignal) => new Promise<void>((r) => signal.addEventListener("abort", () => r())));
    const first = t.speaker.speak("First.", "en-US");
    await flush();
    const second = t.speaker.speak("Second.", "en-US");
    await Promise.all([first, second]);
    expect(t.events).toEqual(["speak-start", "speak-end", "speak-start", "speak-end"]);
  });

  it("tells the echo guard what it is saying, and when it stops (finished or cancelled)", async () => {
    const t = setup({ speakReplies: "browser" });
    const playback: Array<string | null> = [];
    const speaker = createSpeaker({ ...t.deps, onPlayback: (text) => playback.push(text) });
    await speaker.speak("Tamam. Bitti.", "tr-TR");
    expect(playback).toEqual(["Tamam. Bitti.", null]);
    void speaker.speak("Bir daha.", "tr-TR");
    speaker.cancel();
    expect(playback).toEqual(["Tamam. Bitti.", null, "Bir daha.", null]);
  });
});
