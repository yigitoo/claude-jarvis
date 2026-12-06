import { afterEach, describe, expect, it, vi } from "vitest";
import { acquireMic, releaseMic } from "./micStream";

function fakeMic() {
  const stop = vi.fn();
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
  const getUserMedia = vi.fn(() => Promise.resolve(stream));
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  return { getUserMedia, stop };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("micStream", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens one stream for many users and stops it after the last release", async () => {
    const mic = fakeMic();
    const [a, b] = await Promise.all([acquireMic(), acquireMic()]);
    expect(a).toBe(b);
    expect(mic.getUserMedia).toHaveBeenCalledTimes(1);
    releaseMic();
    await flush();
    expect(mic.stop).not.toHaveBeenCalled();
    releaseMic();
    await flush();
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it("asks again after a refusal", async () => {
    const mic = fakeMic();
    mic.getUserMedia.mockImplementationOnce(() => Promise.reject(new Error("NotAllowedError")));
    await expect(acquireMic()).rejects.toThrow();
    releaseMic();
    await acquireMic();
    expect(mic.getUserMedia).toHaveBeenCalledTimes(2);
    releaseMic();
  });

  it("asks for one voice-processed channel: echo cancellation, noise suppression, gain control", async () => {
    const mic = fakeMic();
    await acquireMic();
    expect(mic.getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      video: false,
    });
    releaseMic();
  });
});
