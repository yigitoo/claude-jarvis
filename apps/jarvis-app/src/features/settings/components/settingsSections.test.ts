import { describe, expect, it } from "vitest";
import { filterSections } from "./SettingsScreen";

describe("filterSections", () => {
  it("keeps every section with no filter, and matches names and keywords", () => {
    expect(filterSections("").flat().length).toBeGreaterThan(8);
    expect(filterSections("voice").flat().map((s) => s.id)).toEqual(["voice"]);
    expect(filterSections("dark").flat().map((s) => s.id)).toEqual(["appearance"]);
    expect(filterSections("zzz")).toEqual([]);
  });
});
