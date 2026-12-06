import { describe, expect, it } from "vitest";
import { spokenMode } from "./modeCommand";

describe("spokenMode", () => {
  it.each([
    ["/full", "full"],
    ["full moda geç", "full"],
    ["Jarvis, tam yetki moduna geç.", "full"],
    ["full access", "full"],
    ["build moduna geç", "build"],
    ["switch to plan mode", "plan"],
    ["salt okunur moda geç", "ask"],
  ])("%s -> %s", (text, mode) => {
    expect(spokenMode(text)).toBe(mode);
  });

  it("leaves read-only for the chosen work mode", () => {
    expect(spokenMode("salt okunur moddan çık", "full")).toBe("full");
  });

  it("a longer request is not a switch", () => {
    expect(spokenMode("full access ile youtube uygulamasını aç ve şarkı çal")).toBeNull();
  });
});

describe("spokenMode guards", () => {
  it("does not treat 'tam' alone as full access", () => {
    expect(spokenMode("tam ekran yap")).toBeNull();
    expect(spokenMode("bunu tam yap")).toBeNull();
  });
  it("switches on verbs that end in Turkish letters", () => {
    expect(spokenMode("tam yetkiye geç")).toBe("full");
    expect(spokenMode("tam erişim aç")).toBe("full");
  });
});
