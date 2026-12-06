import { describe, expect, it } from "vitest";
import { opensSomethingElse } from "./orbHandler";

describe("opensSomethingElse", () => {
  it.each([
    ["Bash", "Run: open -a WhatsApp", true],
    ["Bash", 'Run: open -a "Visual Studio Code" ~/Developer/Leash', true],
    ["Bash", "Run: open https://youtube.com", true],
    ["Bash", "Run: open -g -a Spotify", true],
    ["mcp__claude-in-chrome__navigate", "Open in Chrome: https://web.whatsapp.com", true],
    ["Bash", "Run: open README.md", false],
    ["Bash", "Run: npm test", false],
    ["Read", "Read src/a.ts", false],
  ])("%s %s -> %s", (tool, summary, want) => {
    expect(opensSomethingElse(tool, summary)).toBe(want);
  });
});
