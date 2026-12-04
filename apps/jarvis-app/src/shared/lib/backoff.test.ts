import { describe, expect, it } from "vitest";
import { BACKOFF_BASE_MS, BACKOFF_CAP_MS, backoffDelay } from "./backoff";

describe("backoffDelay", () => {
  it("grows exponentially between half and the full ceiling", () => {
    expect(backoffDelay(0, BACKOFF_BASE_MS, BACKOFF_CAP_MS, () => 0)).toBe(BACKOFF_BASE_MS / 2);
    expect(backoffDelay(0, BACKOFF_BASE_MS, BACKOFF_CAP_MS, () => 1)).toBe(BACKOFF_BASE_MS);
    expect(backoffDelay(3, BACKOFF_BASE_MS, BACKOFF_CAP_MS, () => 1)).toBe(BACKOFF_BASE_MS * 8);
  });

  it("never exceeds the cap", () => {
    expect(backoffDelay(50, BACKOFF_BASE_MS, BACKOFF_CAP_MS, () => 1)).toBe(BACKOFF_CAP_MS);
  });
});
