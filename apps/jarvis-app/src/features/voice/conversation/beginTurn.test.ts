import { describe, expect, it, vi } from "vitest";
import { speaker } from "../tts/speaker";
import { micOwner } from "../micLock";
import { beginVoiceTurn } from "./beginTurn";

vi.mock("../tts/speaker", () => ({ speaker: { speak: vi.fn(), cancel: vi.fn(), speaking: true } }));
vi.mock("../tts/audioOut", () => ({ primeAudio: vi.fn() }));

describe("barge-in", () => {
  it("pressing to talk cancels the reply and primes audio inside the gesture", async () => {
    const { primeAudio } = await import("../tts/audioOut");
    beginVoiceTurn();
    expect(speaker.cancel).toHaveBeenCalledTimes(1);
    expect(primeAudio).toHaveBeenCalledTimes(1);
  });

  it("any engine taking the mic for dictation cancels the reply", () => {
    vi.mocked(speaker.cancel).mockClear();
    micOwner.set("dictation");
    micOwner.set(null);
    expect(speaker.cancel).toHaveBeenCalledTimes(1);
  });
});
