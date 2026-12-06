import { describe, expect, it } from "vitest";
import { languageFor } from "./languages";

describe("languageFor", () => {
  it.each([
    ["src/a.tsx", "TypeScript JSX"],
    ["x.mjs", "JavaScript"],
    ["README.md", "Markdown"],
    ["Dockerfile", "Dockerfile"],
    ["conf/app.yml", "YAML"],
    ["Cargo.toml", "TOML"],
  ])("%s is %s", (path, name) => {
    expect(languageFor(path)?.name).toBe(name);
  });

  it("is null for unknown files", () => {
    expect(languageFor("LICENSE")).toBeNull();
    expect(languageFor("notes.weird")).toBeNull();
  });
});
