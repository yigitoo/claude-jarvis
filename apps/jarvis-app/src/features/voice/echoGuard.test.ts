import { describe, expect, it } from "vitest";
import { createEchoGuard, ECHO_TAIL_MS, ECHO_TEXT_WINDOW_MS } from "./echoGuard";

function setup() {
  let t = 1_000;
  const guard = createEchoGuard(() => t);
  return { guard, advance: (ms: number) => (t += ms) };
}

describe("echoGuard", () => {
  it("is quiet when Jarvis has not spoken", () => {
    const { guard } = setup();
    expect(guard.isPlaying()).toBe(false);
    expect(guard.isEcho("tamam")).toBe(false);
  });

  it("treats Jarvis's own words coming back through the mic as echo while it talks", () => {
    const { guard } = setup();
    guard.playbackStarted("Tamam, testleri çalıştırdım. Jarvis olarak iki hata buldum.");
    expect(guard.isPlaying()).toBe(true);
    expect(guard.isEcho("Tamam.")).toBe(true);
    expect(guard.isEcho("jarvis olarak iki hata")).toBe(true);
    // Recognizers misspell a little: most of the words still match.
    expect(guard.isEcho("Jarvis olarak iki hata bulduk")).toBe(true);
  });

  it("lets the user through: words Jarvis is not saying", () => {
    const { guard } = setup();
    guard.playbackStarted("Tamam, testleri çalıştırdım.");
    expect(guard.isEcho("sus")).toBe(false);
    expect(guard.isEcho("Jarvis sus")).toBe(false);
    expect(guard.isEcho("Jarvis, Spotify'ı aç")).toBe(false);
  });

  it("keeps a short audio tail and a longer window for late recognizer text, then forgets", () => {
    const { guard, advance } = setup();
    guard.playbackStarted("Tamam.");
    guard.playbackEnded();
    expect(guard.isPlaying()).toBe(true);
    advance(ECHO_TAIL_MS + 1);
    expect(guard.isPlaying()).toBe(false);
    expect(guard.isEcho("tamam")).toBe(true);
    advance(ECHO_TEXT_WINDOW_MS);
    expect(guard.isEcho("tamam")).toBe(false);
  });

  it("remembers the previous reply's words when a new one starts while they may still echo", () => {
    const { guard, advance } = setup();
    guard.playbackStarted("Birinci cevap.");
    guard.playbackEnded();
    advance(100);
    guard.playbackStarted("İkinci.");
    expect(guard.isEcho("birinci cevap")).toBe(true);
    guard.playbackEnded();
    advance(ECHO_TEXT_WINDOW_MS + 1);
    guard.playbackStarted("Üçüncü.");
    expect(guard.isEcho("birinci cevap")).toBe(false);
  });
});
