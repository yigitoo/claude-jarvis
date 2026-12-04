import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JarvisEvent } from "@superskill/protocol";
import { dispatchVoice, onVoiceStop, reduceVoiceMode, stopVoice, VOICE_OFF, voiceMode, voiceModeEventHandler, type VoiceEvent, type VoiceMode } from "./voiceMode";

const run = (events: VoiceEvent[], from: VoiceMode = VOICE_OFF) => events.reduce(reduceVoiceMode, from);

describe("reduceVoiceMode", () => {
  it("walks a whole voice turn: listen, think, reply, off", () => {
    let s = run([{ type: "listen-start" }]);
    expect(s.phase).toBe("listening");
    s = run([{ type: "submitted", taskId: "t1" }], s);
    expect(s).toEqual({ phase: "thinking", taskId: "t1" });
    s = run([{ type: "speak-start" }, { type: "task-done", taskId: "t1" }], s);
    expect(s.phase).toBe("replying");
    expect(run([{ type: "speak-end" }], s)).toEqual(VOICE_OFF);
  });

  it("ending dictation without sending closes the pill", () => {
    expect(run([{ type: "listen-start" }, { type: "listen-end" }])).toEqual(VOICE_OFF);
  });

  it("a late listen-end does not cancel thinking", () => {
    const s = run([{ type: "listen-start" }, { type: "submitted", taskId: "t1" }, { type: "listen-end" }]);
    expect(s.phase).toBe("thinking");
  });

  it("only the awaited task ends thinking", () => {
    const thinking = run([{ type: "submitted", taskId: "t1" }]);
    expect(run([{ type: "task-done", taskId: "other" }], thinking)).toBe(thinking);
    expect(run([{ type: "task-done", taskId: "t1" }], thinking)).toEqual(VOICE_OFF);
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
    expect(voiceMode.get().phase).toBe("off");
  });
});
