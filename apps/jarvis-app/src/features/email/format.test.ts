import { describe, expect, it } from "vitest";
import { mailTime, matches, recipients, snippet } from "./format";

describe("mailTime", () => {
  const now = new Date(2026, 11, 6, 18, 0).getTime();
  it("shows the clock time for today", () => {
    expect(mailTime(new Date(2026, 11, 6, 9, 5).toISOString(), now)).toMatch(/9.05/);
  });
  it("shows month and day earlier this year", () => {
    expect(mailTime(new Date(2026, 11, 5, 9).toISOString(), now)).not.toMatch(/9.00/);
  });
});

describe("snippet", () => {
  it("folds lines and drops quoted replies", () => {
    expect(snippet("Hi Ann,\n\nSee you\n> old text")).toBe("Hi Ann, See you");
  });
  it("cuts long text", () => {
    expect(snippet("a".repeat(200), 10)).toBe(`${"a".repeat(9)}...`);
  });
});

describe("recipients", () => {
  it("uses local parts and counts the rest", () => {
    expect(recipients({ to: ["a@x.com", "b@x.com"], cc: ["c@x.com", "d@x.com"] })).toBe("a, b, c +1");
  });
});

describe("matches", () => {
  it("is case-insensitive and passes an empty query", () => {
    expect(matches("", "x")).toBe(true);
    expect(matches("HELLO", null, "say hello")).toBe(true);
    expect(matches("nope", "hello")).toBe(false);
  });
});
