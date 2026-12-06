import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEchoGuard } from "./echoGuard";
import type { RecognitionEvent } from "./recognition";
import { COMMAND_SETTLE_MS, FOLLOW_UP_WINDOW_MS, MAX_RESTART_DELAY_MS, REPEAT_WINDOW_MS, RESTART_DELAY_MS, startWakeSession } from "./wakeSession";

vi.mock("./tts/speaker", () => ({ speaker: { speaking: false, cancel: vi.fn() } }));

/** A stand-in for the browser's SpeechRecognition: the test drives its events. */
class FakeRecognition {
  static all: FakeRecognition[] = [];
  static failStart = false;
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((e: RecognitionEvent) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onstart: (() => void) | null = null;
  results: Array<{ text: string; final: boolean }> = [];
  aborted = false;
  constructor() {
    FakeRecognition.all.push(this);
  }
  start() {
    if (FakeRecognition.failStart) throw new Error("InvalidStateError");
    this.onstart?.();
  }
  stop() {
    this.onend?.();
  }
  abort() {
    this.aborted = true;
    this.onend?.();
  }
  /** Appends results and fires one event from `from` (Android re-sends from 0). */
  say(entries: Array<{ text: string; final?: boolean }>, from = this.results.length) {
    this.results.push(...entries.map((e) => ({ text: e.text, final: e.final ?? true })));
    this.emit(from);
  }
  emit(from: number) {
    const results = Object.assign(
      this.results.map((r) => Object.assign([{ transcript: r.text }], { isFinal: r.final })),
      { length: this.results.length },
    );
    this.onresult?.({ resultIndex: from, results } as unknown as RecognitionEvent);
  }
}

const latest = () => FakeRecognition.all[FakeRecognition.all.length - 1]!;

function setup() {
  let t = 10_000;
  const now = () => t;
  const guard = createEchoGuard(now);
  const speech = { speaking: false, cancel: vi.fn() };
  const commands: string[] = [];
  const states: string[] = [];
  const stop = startWakeSession({ lang: "tr-TR", onState: (s) => states.push(s), onCommand: (c) => commands.push(c), guard, speech, now });
  return { guard, speech, commands, states, stop, advance: (ms: number) => ((t += ms), vi.advanceTimersByTime(ms)) };
}

describe("startWakeSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeRecognition.all = [];
    FakeRecognition.failStart = false;
    Object.assign(window, { SpeechRecognition: FakeRecognition });
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  });

  it("runs 'Jarvis, <command>' once", () => {
    const s = setup();
    latest().say([{ text: "Jarvis, testleri çalıştır" }]);
    expect(s.commands).toEqual(["testleri çalıştır"]);
    expect(s.states).toContain("heard");
    s.stop();
  });

  it("goes back to listening after a command, so the pill doesn't stay up", () => {
    const s = setup();
    latest().say([{ text: "Jarvis, instagramı aç" }]);
    expect(s.states.at(-1)).toBe("heard");
    s.advance(COMMAND_SETTLE_MS);
    expect(s.states.at(-1)).toBe("listening");
    s.stop();
  });

  it("goes back to listening when the name alone is not followed by a command", () => {
    const s = setup();
    latest().say([{ text: "Jarvis." }]);
    expect(s.states.at(-1)).toBe("heard");
    s.advance(FOLLOW_UP_WINDOW_MS);
    expect(s.states.at(-1)).toBe("listening");
    s.stop();
  });

  it("takes the next sentence as the command after the name alone", () => {
    const s = setup();
    latest().say([{ text: "Jarvis." }]);
    expect(s.commands).toEqual([]);
    expect(s.states).toContain("heard");
    s.advance(2000);
    latest().say([{ text: "testleri çalıştır" }]);
    expect(s.commands).toEqual(["testleri çalıştır"]);
    // Only the one sentence: what follows needs the name again.
    latest().say([{ text: "ve commit at" }]);
    expect(s.commands).toEqual(["testleri çalıştır"]);
    s.stop();
  });

  it("forgets the name alone after the follow-up window", () => {
    const s = setup();
    latest().say([{ text: "Jarvis" }]);
    s.advance(FOLLOW_UP_WINDOW_MS + 1);
    latest().say([{ text: "bugün hava güzel" }]);
    expect(s.commands).toEqual([]);
    s.stop();
  });

  it("takes a re-sent final result once (Chrome on Android repeats them)", () => {
    const s = setup();
    latest().say([{ text: "Jarvis, Spotify'ı aç" }]);
    latest().emit(0);
    latest().say([{ text: "ve sesi kıs", final: false }], 0);
    expect(s.commands).toEqual(["Spotify'ı aç"]);
    s.stop();
  });

  it("does not run the same command twice from a restarted recognizer within the repeat window", () => {
    const s = setup();
    latest().say([{ text: "Jarvis, Spotify'ı aç" }]);
    latest().stop();
    s.advance(RESTART_DELAY_MS);
    latest().say([{ text: "Jarvis Spotify'ı aç" }]);
    expect(s.commands).toEqual(["Spotify'ı aç"]);
    s.advance(REPEAT_WINDOW_MS);
    latest().say([{ text: "Jarvis Spotify'ı aç" }]);
    expect(s.commands).toEqual(["Spotify'ı aç", "Spotify'ı aç"]);
    s.stop();
  });

  it("ignores its own reply heard through the mic: no command, no self-interrupt", () => {
    const s = setup();
    s.speech.speaking = true;
    s.guard.playbackStarted("Tamam. Jarvis olarak testleri çalıştırdım.");
    latest().say([{ text: "Tamam" }]);
    latest().say([{ text: "Jarvis olarak testleri çalıştırdım" }]);
    expect(s.speech.cancel).not.toHaveBeenCalled();
    expect(s.commands).toEqual([]);
    expect(s.states).not.toContain("heard");
    s.stop();
  });

  it("a command said over a reply cancels it before the command runs (so its answer can speak)", () => {
    const s = setup();
    s.speech.speaking = true;
    const order: string[] = [];
    s.speech.cancel.mockImplementation(() => void order.push("cancel"));
    const unsub = { n: s.commands.length };
    latest().say([{ text: "Jarvis saat kaç" }]);
    order.push(...s.commands.slice(unsub.n).map(() => "command"));
    expect(order).toEqual(["cancel", "command"]);
    s.stop();
  });

  it("still stops when the user says a stop word Jarvis is not saying", () => {
    const s = setup();
    s.speech.speaking = true;
    s.guard.playbackStarted("Tamam. Testleri çalıştırdım.");
    latest().say([{ text: "sus", final: false }]);
    expect(s.speech.cancel).toHaveBeenCalledTimes(1);
    s.stop();
  });

  it("backs off when the recognizer keeps ending at once, and recovers when it hears something", () => {
    const s = setup();
    const count = () => FakeRecognition.all.length;
    latest().stop();
    s.advance(RESTART_DELAY_MS);
    expect(count()).toBe(2);
    latest().stop();
    s.advance(RESTART_DELAY_MS);
    expect(count()).toBe(2); // waiting longer now
    s.advance(RESTART_DELAY_MS * 3);
    expect(count()).toBe(3);
    for (let i = 0; i < 10; i++) {
      latest().stop();
      s.advance(MAX_RESTART_DELAY_MS);
    }
    expect(count()).toBe(13); // capped, never stuck
    latest().say([{ text: "merhaba" }]);
    latest().stop();
    s.advance(RESTART_DELAY_MS);
    expect(count()).toBe(14);
    s.stop();
  });

  it("survives a recognizer that refuses to start, and stops cleanly", () => {
    FakeRecognition.failStart = true;
    const s = setup();
    expect(FakeRecognition.all).toHaveLength(1);
    FakeRecognition.failStart = false;
    s.advance(RESTART_DELAY_MS * 2);
    expect(FakeRecognition.all).toHaveLength(2);
    s.stop();
    expect(latest().aborted).toBe(true);
    s.advance(MAX_RESTART_DELAY_MS);
    expect(FakeRecognition.all).toHaveLength(2);
  });
});
