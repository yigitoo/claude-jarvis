import { describe, expect, it } from "vitest";
import { describeTool } from "../src/security/risk/summary.js";

describe("describeTool", () => {
  it("gives Bash its description as the title and the full command as detail", () => {
    expect(describeTool("Bash", { command: "npm test -- --run", description: "Run the tests" }, "/w")).toEqual({ title: "Run the tests", detail: "npm test -- --run" });
  });
  it("uses the path for file tools, relative to the workspace", () => {
    expect(describeTool("Read", { file_path: "/w/src/a.ts" }, "/w")).toEqual({ detail: "src/a.ts" });
  });
  it("redacts secrets in the command", () => {
    const d = describeTool("Bash", { command: "curl -H 'Authorization: Bearer sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789'" }, "/w");
    expect(d.detail).not.toContain("abcdefghijklmnopqrstuvwxyz0123456789");
  });
});
