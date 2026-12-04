import { describe, expect, it } from "vitest";
import { greetingFor } from "./greeting";

const at = (h: number, m = 0) => new Date(2026, 11, 4, h, m);

describe("greetingFor", () => {
  it.each([
    [5, "Good morning"],
    [11, "Good morning"],
    [12, "Good afternoon"],
    [17, "Good afternoon"],
    [18, "Good evening"],
    [23, "Good evening"],
    [0, "Good evening"],
    [4, "Good evening"],
  ])("%i:00 -> %s", (h, text) => {
    expect(greetingFor(at(h))).toBe(text);
  });
});
