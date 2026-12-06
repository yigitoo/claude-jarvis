import { describe, expect, it } from "vitest";
import { bytes, hudMode, micOpen, uptime } from "./hudState";
import { addTime, IDLE, leftMs, remainingShare, togglePause } from "./timer";

describe("hudMode", () => {
  it("follows the voice arc first", () => {
    expect(hudMode("listening", "off")).toBe("listening");
    expect(hudMode("transcribing", "listening")).toBe("thinking");
    expect(hudMode("thinking", "listening")).toBe("thinking");
    expect(hudMode("replying", "off")).toBe("speaking");
    expect(hudMode("failed", "listening")).toBe("failed");
  });

  it("falls back to the wake word when voice is off", () => {
    expect(hudMode("off", "listening")).toBe("armed");
    expect(hudMode("off", "heard")).toBe("listening");
    expect(hudMode("done", "paused")).toBe("standby");
    expect(hudMode("off", "off")).toBe("standby");
  });

  it("reports the mic as open only while it is", () => {
    expect(micOpen("off", "listening")).toBe(true);
    expect(micOpen("listening", "off")).toBe(true);
    expect(micOpen("thinking", "paused")).toBe(false);
  });
});

describe("formatting", () => {
  it("formats bytes", () => {
    expect(bytes(16 * 1024 ** 3)).toBe("16 GB");
    expect(bytes(5.25 * 1024 ** 3)).toBe("5.3 GB");
    expect(bytes(512)).toBe("512 B");
  });

  it("formats uptime", () => {
    expect(uptime(93_784)).toBe("1d 2h");
    expect(uptime(7260)).toBe("2h 1m");
    expect(uptime(59)).toBe("0m");
  });
});

describe("timer", () => {
  it("starts, extends, pauses and resumes", () => {
    let t = addTime(IDLE, 60_000, 0);
    expect(t).toEqual({ state: "running", endsAt: 60_000, totalMs: 60_000 });
    expect(leftMs(t, 15_000)).toBe(45_000);
    expect(remainingShare(t, 15_000)).toBe(0.75);
    t = addTime(t, 60_000, 15_000);
    expect(leftMs(t, 15_000)).toBe(105_000);
    t = togglePause(t, 25_000);
    expect(t).toMatchObject({ state: "paused", leftMs: 95_000 });
    expect(leftMs(t, 999_999)).toBe(95_000);
    t = togglePause(t, 100_000);
    expect(leftMs(t, 100_000)).toBe(95_000);
    expect(leftMs(t, 300_000)).toBe(0);
  });
});
