import { afterEach, describe, expect, it, vi } from "vitest";
import type { SpeechStatus, TranscriptionResult } from "@superskill/protocol";
import { ApiError } from "../../shared/api/errors";
import { createDaemonEngine, MIN_RECORDING_MS, speechLanguage, type DaemonEngineDeps } from "./daemonEngine";
import { selectEngine, type SpeechHandlers } from "./engine";
import { micOwner } from "./micLock";
import type { Capture } from "./pcmCapture";
import { SPEECH_RATE } from "./capture/downsample";
import { speechErrorMessage } from "./speechErrors";
import { summarizeSpeech } from "../settings/components/SpeechEngineRow";

const status = (ready: boolean): SpeechStatus => ({ enabled: true, ready, engine: ready ? "whisper-server" : null, engines: [], models: [], ...(ready ? {} : { hint: "brew install whisper-cpp" }) });

describe("selectEngine", () => {
  it("prefers the computer's own transcription when it is ready and the page can capture", () => {
    expect(selectEngine({ status: status(true), capture: true, webSpeech: true })).toBe("daemon");
    expect(selectEngine({ status: status(true), capture: true, webSpeech: false })).toBe("daemon");
  });

  it("falls back to Web Speech when the daemon is not ready, unknown, or the page cannot capture", () => {
    expect(selectEngine({ status: status(false), capture: true, webSpeech: true })).toBe("web-speech");
    expect(selectEngine({ status: undefined, capture: true, webSpeech: true })).toBe("web-speech");
    expect(selectEngine({ status: status(true), capture: false, webSpeech: true })).toBe("web-speech");
  });

  it("has no engine when neither works (the desktop webview without a ready daemon)", () => {
    expect(selectEngine({ status: status(false), capture: true, webSpeech: false })).toBeNull();
    expect(selectEngine({ status: undefined, capture: false, webSpeech: false })).toBeNull();
  });

  it("settings explains the choice", () => {
    expect(summarizeSpeech("daemon", status(true)).engine).toMatch(/On your computer/);
    expect(summarizeSpeech("web-speech", status(false)).detail).toMatch(/brew install whisper-cpp/);
    expect(summarizeSpeech(null, undefined).ready).toBe(false);
  });

  it("names each local engine", () => {
    expect(summarizeSpeech("daemon", { ...status(true), engine: "parakeet" }).engine).toBe("On your computer · Parakeet unified (English)");
    expect(summarizeSpeech("daemon", { ...status(true), engine: "hex" }).engine).toBe("On your computer · Hex");
    expect(summarizeSpeech("daemon", status(true)).engine).toBe("On your computer · whisper.cpp");
  });
});

function fakeCapture(seconds: number) {
  const samples = new Int16Array(Math.round(seconds * SPEECH_RATE)).fill(1000);
  const capture: Capture = { meterDb: () => -30, record: () => ({ stop: () => samples, cancel: vi.fn() }) };
  return capture;
}

function setup(seconds: number, transcribe: DaemonEngineDeps["transcribe"] = async () => ({ text: " hello ", language: "en", durationMs: 1000, engine: "whisper-server" })) {
  const deps = { acquire: vi.fn(async () => fakeCapture(seconds)), release: vi.fn(), transcribe: vi.fn(transcribe) };
  const calls: string[] = [];
  const h: SpeechHandlers = {
    onListening: () => calls.push("listening"),
    onPartial: (t) => calls.push(`partial:${t}`),
    onFinal: (t) => calls.push(`final:${t}`),
    onTranscribing: () => calls.push("transcribing"),
    onError: (e) => calls.push(`error:${e.code}`),
    onEnd: () => calls.push("end"),
  };
  const session = createDaemonEngine(deps).start("tr-TR", h);
  return { deps, calls, session };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("daemon engine", () => {
  afterEach(() => micOwner.set(null));

  it("records, sends a 16 kHz WAV with the base language, and delivers the text once", async () => {
    const { deps, calls, session } = setup(1.2);
    await flush();
    expect(micOwner.get()).toBe("dictation");
    session.stop();
    expect(deps.release).toHaveBeenCalledTimes(1);
    await flush();
    expect(calls).toEqual(["listening", "transcribing", "final:hello", "end"]);
    const [wav, q] = deps.transcribe.mock.calls[0] ?? [];
    expect(q).toEqual({ language: "tr" });
    expect(new TextDecoder().decode(wav?.subarray(0, 4))).toBe("RIFF");
    expect(new DataView(wav?.buffer ?? new ArrayBuffer(0)).getUint32(24, true)).toBe(SPEECH_RATE);
    expect(micOwner.get()).toBeNull();
  });

  it("drops a mis-tap without sending it", async () => {
    const { deps, calls, session } = setup((MIN_RECORDING_MS - 100) / 1000);
    await flush();
    session.stop();
    await flush();
    expect(deps.transcribe).not.toHaveBeenCalled();
    expect(calls).toEqual(["listening", "end"]);
  });

  it("ends an empty turn quietly and reports a daemon error with its message", async () => {
    const empty = setup(1, async (): Promise<TranscriptionResult> => ({ text: "  ", language: null, durationMs: 1000, engine: "whisper-server" }));
    await flush();
    empty.session.stop();
    await flush();
    expect(empty.calls.some((c) => c.startsWith("error:"))).toBe(false);
    expect(empty.calls.at(-1)).toBe("end");

    const broken = setup(1, async () => {
      throw new ApiError("http", "whisper-server is not running", 503);
    });
    await flush();
    broken.session.stop();
    await flush();
    expect(broken.calls).toContain("error:transcription-failed");
    expect(broken.calls.at(-1)).toBe("end");
  });

  it("maps a refused microphone to not-allowed", async () => {
    const deps = { acquire: vi.fn(() => Promise.reject(new DOMException("no", "NotAllowedError"))), release: vi.fn(), transcribe: vi.fn() };
    const calls: string[] = [];
    createDaemonEngine(deps).start("en-US", { onListening: vi.fn(), onPartial: vi.fn(), onFinal: vi.fn(), onTranscribing: vi.fn(), onError: (e) => calls.push(e.code), onEnd: () => calls.push("end") });
    await flush();
    expect(calls).toEqual(["not-allowed", "end"]);
    expect(deps.release).toHaveBeenCalledTimes(1);
  });

  it("abort cancels the upload quietly", async () => {
    let signal: AbortSignal | undefined;
    const { calls, session } = setup(1, (_w, _q, s) => {
      signal = s;
      return new Promise(() => undefined);
    });
    await flush();
    session.stop();
    session.abort();
    await flush();
    expect(signal?.aborted).toBe(true);
    expect(calls).toEqual(["listening", "transcribing", "end"]);
  });

  it("speaks whisper's language codes", () => {
    expect(speechLanguage("en-US")).toBe("en");
    expect(speechLanguage("tr")).toBe("tr");
  });
});

describe("permission copy", () => {
  afterEach(() => {
    delete window.__JARVIS_DESKTOP__;
  });

  it("points the desktop app at System Settings, not browser site settings", () => {
    expect(speechErrorMessage("not-allowed")).toMatch(/browser's site settings/);
    window.__JARVIS_DESKTOP__ = { platform: "macos" } as unknown as NonNullable<Window["__JARVIS_DESKTOP__"]>;
    expect(speechErrorMessage("not-allowed")).toMatch(/System Settings/);
    expect(speechErrorMessage("not-allowed")).not.toMatch(/browser/);
  });

  it("does not send Linux or Windows users to macOS System Settings", () => {
    for (const platform of ["linux", "windows"]) {
      window.__JARVIS_DESKTOP__ = { platform } as unknown as NonNullable<Window["__JARVIS_DESKTOP__"]>;
      expect(speechErrorMessage("not-allowed")).not.toMatch(/System Settings|browser/);
      expect(speechErrorMessage("not-allowed")).toMatch(/privacy settings/);
    }
  });
});
