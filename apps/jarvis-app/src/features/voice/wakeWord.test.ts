import { describe, expect, it } from "vitest";
import { parseWakeCommand } from "./wakeWord";

describe("parseWakeCommand", () => {
  it.each([
    ["Jarvis, open Spotify", "open Spotify"],
    ["hey jarvis run the tests", "run the tests"],
    ["Carvis spotify'ı aç", "spotify'ı aç"],
    ["JARVIS", ""],
  ])("%s -> %s", (said, command) => {
    expect(parseWakeCommand(said)).toBe(command);
  });

  it("handles the Turkish dotless i ('Jarvıs')", () => {
    expect(parseWakeCommand("Jarvıs müziği durdur")).toBe("müziği durdur");
  });

  it.each([
    ["Tamam Jarvis, testleri çalıştır", "testleri çalıştır"],
    ["Ey Jarvis müziği aç", "müziği aç"],
    ["hey ok jarvis open mail", "open mail"],
    ["Jar vis spotify'ı aç", "spotify'ı aç"],
    ["Javis yarın sabah toplantı kur", "yarın sabah toplantı kur"],
    ["Çarvis ışıkları kapat", "ışıkları kapat"],
    ["Jarviz?", ""],
  ])("recognizer variants: %s -> %s", (said, command) => {
    expect(parseWakeCommand(said)).toBe(command);
  });

  it("ignores the name deep in a sentence or after real words", () => {
    expect(parseWakeCommand("bence jarvis iyi çalışmıyor")).toBeNull();
    expect(parseWakeCommand("hey hey hey jarvis aç")).toBeNull();
  });

  it("ignores speech not addressed to Jarvis", () => {
    expect(parseWakeCommand("open spotify jarvis")).toBeNull();
    expect(parseWakeCommand("")).toBeNull();
  });
});
