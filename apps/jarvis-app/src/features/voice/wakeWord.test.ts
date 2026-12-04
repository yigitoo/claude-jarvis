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

  it("ignores speech not addressed to Jarvis", () => {
    expect(parseWakeCommand("open spotify jarvis")).toBeNull();
    expect(parseWakeCommand("")).toBeNull();
  });
});
