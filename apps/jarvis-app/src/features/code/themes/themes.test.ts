import { describe, expect, it } from "vitest";
import { EDITOR_THEMES, isEditorThemeId, resolveEditorTheme } from "./ids";
import { PALETTES, editorThemeExtension } from "./index";

describe("editor themes", () => {
  it("has a palette for every named theme, light or dark as labelled", () => {
    for (const t of EDITOR_THEMES) {
      if (t.id === "jarvis") continue;
      expect(PALETTES[t.id].dark).toBe(t.dark);
      expect(editorThemeExtension(t.id)).toBeTruthy();
    }
  });

  it("uses only hex colours in the palettes", () => {
    for (const pal of Object.values(PALETTES)) {
      for (const v of [...Object.values(pal.chrome), ...Object.values(pal.syntax)]) {
        if (typeof v === "string") expect(v).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
      }
    }
  });

  it("follows the app under auto", () => {
    expect(resolveEditorTheme("auto", true, "gruvbox-dark", "gruvbox-light")).toBe("gruvbox-dark");
    expect(resolveEditorTheme("auto", false, "gruvbox-dark", "gruvbox-light")).toBe("gruvbox-light");
    expect(resolveEditorTheme("nord", false, "gruvbox-dark", "gruvbox-light")).toBe("nord");
    expect(isEditorThemeId("auto")).toBe(false);
  });
});
