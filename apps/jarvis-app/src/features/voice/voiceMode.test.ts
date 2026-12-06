import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JarvisEvent } from "@superskill/protocol";
import { dispatchVoice, DONE_HOLD_MS, FAILED_HOLD_MS, onVoiceAbort, onVoiceStop, reduceVoiceMode, stopVoice, VOICE_OFF, voiceMode, voiceModeEventHandler, type VoiceEvent, type VoiceMode } from "./voiceMode";

const run = (events: VoiceEvent[], from: VoiceMode = VOICE_OFF) => events.reduce(reduceVoiceMode, from);

describe("reduceVoiceMode", () => {
  it("walks a whole voice turn: listen, transcribe, think, reply, done, off", () => {
    let s = run([{ type: "listen-start" }]);
    expect(s.phase).toBe("listening");
    s = run([{ type: "transcribe-start" }], s);
    expect(s.phase).toBe("transcribing");
    s = run([{ type: "submitted", taskId: "t1" }], s);
    expect(s).toEqual({ phase: "thinking", taskId: "t1" });
    s = run([{ type: "speak-start" }, { type: "task-done", taskId: "t1" }], s);
    expect(s.phase).toBe("replying");
    s = run([{ type: "speak-end" }], s);
    expect(s.phase).toBe("done");
    expect(run([{ type: "settle" }], s)).toEqual(VOICE_OFF);
  });

  it("ending dictation without sending wipes the pill, then closes it", () => {
    expect(run([{ type: "listen-start" }, { type: "listen-end" }]).phase).toBe("done");
    expect(run([{ type: "listen-start" }, { type: "transcribe-start" }, { type: "listen-end" }]).phase).toBe("done");
    expect(run([{ type: "listen-start" }, { type: "listen-end" }, { type: "settle" }])).toEqual(VOICE_OFF);
  });

  it("a failure turns coral with its reason from any phase; settle only ends done or failed", () => {
    const failed = run([{ type: "listen-start" }, { type: "fail", message: "No microphone found." }]);
    expect(failed).toEqual({ phase: "failed", taskId: null, message: "No microphone found." });
    expect(run([{ type: "settle" }], failed)).toEqual(VOICE_OFF);
    const listening = run([{ type: "listen-start" }]);
    expect(run([{ type: "settle" }], listening)).toBe(listening);
  });

  it("tapping the pill to finish still shows transcribing", () => {
    expect(run([{ type: "transcribe-start" }]).phase).toBe("transcribing");
    const thinking = run([{ type: "submitted", taskId: "t1" }]);
    expect(run([{ type: "transcribe-start" }], thinking)).toBe(thinking);
  });

  it("a late listen-end does not cancel thinking", () => {
    const s = run([{ type: "listen-start" }, { type: "submitted", taskId: "t1" }, { type: "listen-end" }]);
    expect(s.phase).toBe("thinking");
  });

  it("only the awaited task ends thinking", () => {
    const thinking = run([{ type: "submitted", taskId: "t1" }]);
    expect(run([{ type: "task-done", taskId: "other" }], thinking)).toBe(thinking);
    expect(run([{ type: "task-done", taskId: "t1" }], thinking).phase).toBe("done");
  });

  it("speaking again while thinking or replying reopens listening", () => {
    expect(run([{ type: "submitted", taskId: "t1" }, { type: "listen-start" }]).phase).toBe("listening");
    expect(run([{ type: "speak-start" }, { type: "listen-start" }]).phase).toBe("listening");
  });

  it("stop always wins; stray ends are ignored when off", () => {
    expect(run([{ type: "speak-start" }, { type: "stop" }])).toEqual(VOICE_OFF);
    expect(run([{ type: "listen-end" }, { type: "speak-end" }])).toBe(VOICE_OFF);
  });
});

describe("voice mode store", () => {
  beforeEach(() => voiceMode.set(VOICE_OFF));
  afterEach(() => vi.useRealTimers());

  it("done and failed settle to off on their own", () => {
    vi.useFakeTimers();
    dispatchVoice({ type: "listen-start" });
    dispatchVoice({ type: "listen-end" });
    expect(voiceMode.get().phase).toBe("done");
    vi.advanceTimersByTime(DONE_HOLD_MS);
    expect(voiceMode.get()).toEqual(VOICE_OFF);
    dispatchVoice({ type: "fail", message: "x" });
    vi.advanceTimersByTime(DONE_HOLD_MS);
    expect(voiceMode.get().phase).toBe("failed");
    vi.advanceTimersByTime(FAILED_HOLD_MS);
    expect(voiceMode.get()).toEqual(VOICE_OFF);
  });

  it("a new phase cancels a pending settle", () => {
    vi.useFakeTimers();
    dispatchVoice({ type: "listen-start" });
    dispatchVoice({ type: "listen-end" });
    dispatchVoice({ type: "submitted", taskId: "t1" });
    vi.advanceTimersByTime(DONE_HOLD_MS * 2);
    expect(voiceMode.get().phase).toBe("thinking");
  });

  it("stopVoice notifies the mic owners and turns the pill off", () => {
    const listener = vi.fn();
    const off = onVoiceStop(listener);
    dispatchVoice({ type: "listen-start" });
    stopVoice();
    off();
    stopVoice();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(voiceMode.get()).toEqual(VOICE_OFF);
  });

  it("finishes thinking when the voice task reaches a final state", () => {
    dispatchVoice({ type: "submitted", taskId: "t1" });
    const update = (status: string) => ({ type: "task.updated", at: new Date().toISOString(), task: { id: "t1", status } }) as unknown as JarvisEvent;
    const ctx = { qc: undefined as never, deviceId: null };
    voiceModeEventHandler(update("running"), ctx);
    expect(voiceMode.get().phase).toBe("thinking");
    voiceModeEventHandler(update("succeeded"), ctx);
    expect(voiceMode.get().phase).toBe("done");
  });
});

describe("speaking over an open recording", () => {
  it("drops the recording when Jarvis starts talking while listening, not otherwise", () => {
    const aborted = vi.fn();
    const off = onVoiceAbort(aborted);
    dispatchVoice({ type: "stop" });
    dispatchVoice({ type: "listen-start" });
    dispatchVoice({ type: "speak-start" });
    expect(aborted).toHaveBeenCalledTimes(1);
    dispatchVoice({ type: "speak-end" });
    dispatchVoice({ type: "speak-start" });
    expect(aborted).toHaveBeenCalledTimes(1);
    off();
    dispatchVoice({ type: "stop" });
  });
});
