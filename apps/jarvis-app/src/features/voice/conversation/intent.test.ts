import { describe, expect, it } from "vitest";
import { wantsWork } from "./intent";

describe("wantsWork", () => {
  it.each([
    "Fix the failing test in the daemon",
    "Jarvis, add a dark mode toggle",
    "Can you run the tests",
    "Please open a PR for the docs fix",
    "Summarize yesterday's commits and open a PR for the docs fix",
    "testleri düzelt",
    "bir PR aç",
    "bunu düzeltir misin?",
    "README'yi güncelle lütfen",
  ])("treats %j as work", (t) => expect(wantsWork(t)).toBe(true));

  it.each([
    "What changed yesterday?",
    "Why is the build slow",
    "Summarize yesterday's commits",
    "How do I add a workspace?",
    "dün ne değişti?",
    "bu fonksiyon ne yapıyor",
    "",
  ])("treats %j as a question", (t) => expect(wantsWork(t)).toBe(false));

  it("treats a bare yes as confirming Jarvis's offer only inside a conversation", () => {
    expect(wantsWork("Yes, do it", true)).toBe(true);
    expect(wantsWork("evet yap", true)).toBe(true);
    expect(wantsWork("tamam", true)).toBe(true);
    expect(wantsWork("Yes", false)).toBe(false);
  });
});

describe("wantsWork: Turkish requests with an after-thought", () => {
  it("a polite request mid-sentence is work", () => {
    expect(wantsWork("uygulamayı geri açar mısın? Ay kanamda.")).toBe(true);
    expect(wantsWork("YouTube'u açar mısın")).toBe(true);
  });
  it("a question stays a question", () => {
    expect(wantsWork("projelerim ne durumda?")).toBe(false);
  });
});
