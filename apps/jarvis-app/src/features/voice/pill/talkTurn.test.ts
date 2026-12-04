import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VoiceState } from "../../../shared/lib/desktopShell";
import type { SpeechEngine, SpeechHandlers } from "../engine";
import { FAILED_HOLD_MS } from "../voiceMode";
import { createTalkTurns, HANDOFF_TIMEOUT_MS, type TalkTurnDeps } from "./talkTurn";

/** An engine whose sessions the test drives by hand. */
function fakeEngine() {
  const sessions: { h: SpeechHandlers; stop: ReturnType<typeof vi.fn>; abort: ReturnType<typeof vi.fn> }[] = [];
  const engine: SpeechEngine = {
    id: "daemon",
    start(_lang, h) {
      const s = { h, stop: vi.fn(), abort: vi.fn(() => h.onEnd()) };
      sessions.push(s);
      return { stop: s.stop, abort: s.abort };
    },
  };
  return { engine, sessions };
}

function setup(engine: SpeechEngine | null, submit: TalkTurnDeps["submit"] = () => Promise.resolve()) {
  let state: VoiceState = "listening";
  const reported: VoiceState[] = [];
  const submitted: string[] = [];
  const turns = createTalkTurns({
    engine: () => engine,
    lang: () => "en-US",
    state: () => state,
    report: (s) => {
      reported.push(s);
      state = s;
    },
    submit: (text) => {
      submitted.push(text);
      return submit(text);
    },
    setTimer: (run, ms) => {
      const t = setTimeout(run, ms);
      return () => clearTimeout(t);
    },
  });
  return { turns, reported, submitted, setState: (s: VoiceState) => (state = s) };
}

describe("talk key turns (desktop pill window)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("records, shows transcribing, then hands the text to the main window", async () => {
    const { engine, sessions } = fakeEngine();
    const { turns, reported, submitted } = setup(engine);
    turns.start();
    expect(turns.active()).toBe(true);
    turns.stop();
    expect(sessions[0]?.stop).toHaveBeenCalledOnce();
    sessions[0]?.h.onTranscribing();
    sessions[0]?.h.onFinal("what's on my calendar");
    sessions[0]?.h.onEnd();
    await vi.advanceTimersByTimeAsync(0);
    expect(reported).toEqual(["transcribing"]);
    expect(submitted).toEqual(["what's on my calendar"]);
    expect(turns.active()).toBe(false);
  });

  it("a mis-tap with nothing said just hides the pill", () => {
    const { engine, sessions } = fakeEngine();
    const { turns, reported, submitted } = setup(engine);
    turns.start();
    turns.stop();
    sessions[0]?.h.onEnd();
    expect(reported).toEqual(["off"]);
    expect(submitted).toEqual([]);
  });

  it("shows failed, then off, when transcription fails", () => {
    const { engine, sessions } = fakeEngine();
    const { turns, reported } = setup(engine);
    turns.start();
    sessions[0]?.h.onError({ code: "transcription-failed", message: "nope" });
    sessions[0]?.h.onEnd();
    expect(reported).toEqual(["failed"]);
    vi.advanceTimersByTime(FAILED_HOLD_MS);
    expect(reported).toEqual(["failed", "off"]);
  });

  it("fails without an engine", () => {
    const { turns, reported } = setup(null);
    turns.start();
    expect(reported).toEqual(["failed"]);
    expect(turns.active()).toBe(false);
  });

  it("fails when the main window refuses the command", async () => {
    const { engine, sessions } = fakeEngine();
    const { turns, reported } = setup(engine, () => Promise.reject(new Error("Open Jarvis and pair this computer first")));
    turns.start();
    sessions[0]?.h.onFinal("hello");
    sessions[0]?.h.onEnd();
    await vi.advanceTimersByTimeAsync(0);
    expect(reported).toEqual(["failed"]);
  });

  it("fails if nobody takes the hand-off, but not once the main window has", async () => {
    const { engine, sessions } = fakeEngine();
    const stuck = setup(engine);
    stuck.turns.start();
    sessions[0]?.h.onTranscribing();
    sessions[0]?.h.onFinal("hello");
    sessions[0]?.h.onEnd();
    await vi.advanceTimersByTimeAsync(HANDOFF_TIMEOUT_MS);
    expect(stuck.reported).toEqual(["transcribing", "failed"]);

    const taken = setup(engine);
    taken.turns.start();
    sessions[1]?.h.onTranscribing();
    sessions[1]?.h.onFinal("hello");
    sessions[1]?.h.onEnd();
    taken.setState("thinking"); // the main window's voice task
    await vi.advanceTimersByTimeAsync(HANDOFF_TIMEOUT_MS + FAILED_HOLD_MS);
    expect(taken.reported).toEqual(["transcribing"]);
  });

  it("a new press drops the old recording without reporting for it", () => {
    const { engine, sessions } = fakeEngine();
    const { turns, reported } = setup(engine);
    turns.start();
    turns.start();
    expect(sessions[0]?.abort).toHaveBeenCalledOnce();
    expect(reported).toEqual([]);
    expect(turns.active()).toBe(true);
  });

  it("a failed turn's pending off is cancelled by the next press", () => {
    const { engine, sessions } = fakeEngine();
    const { turns, reported } = setup(engine);
    turns.start();
    sessions[0]?.h.onError({ code: "no-speech", message: "Didn't catch that." });
    turns.start();
    vi.advanceTimersByTime(FAILED_HOLD_MS);
    expect(reported).toEqual(["failed"]);
  });
});
