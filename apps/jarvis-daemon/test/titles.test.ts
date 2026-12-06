import { describe, expect, it } from "vitest";
import { titleFromPrompt } from "../src/util/text.js";

describe("titleFromPrompt", () => {
  it("drops a leading wake word", () => {
    expect(titleFromPrompt("Jarvis, open YouTube")).toBe("Open YouTube");
    expect(titleFromPrompt("hey jarvis youtube'u aç")).toBe("Youtube'u aç");
  });
  it("leaves other prompts alone", () => {
    expect(titleFromPrompt("fix the login bug\nmore detail")).toBe("fix the login bug");
    expect(titleFromPrompt("Jarvisify the readme")).toBe("Jarvisify the readme");
  });
});
