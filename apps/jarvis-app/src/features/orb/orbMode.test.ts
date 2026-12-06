import { describe, expect, it } from "vitest";
import { orbMode } from "./orbMode";

describe("orbMode", () => {
  it("follows the voice arc and breathes when nothing happens", () => {
    expect(orbMode("listening")).toBe("listening");
    expect(orbMode("transcribing")).toBe("thinking");
    expect(orbMode("replying")).toBe("speaking");
    expect(orbMode("failed")).toBe("failed");
    expect(orbMode("off")).toBe("armed");
    expect(orbMode("done")).toBe("armed");
  });
});
