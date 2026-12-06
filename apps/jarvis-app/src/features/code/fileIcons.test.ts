import { describe, expect, it } from "vitest";
import { langBadge, plainFileIcon } from "./fileIcons";

describe("file icons", () => {
  it("gives each language its own badge", () => {
    const texts = ["a.dart", "a.go", "a.rs", "a.js", "a.ts", "a.py"].map((n) => langBadge(n)!);
    expect(texts.map((b) => b.text)).toEqual(["DT", "GO", "RS", "JS", "TS", "PY"]);
    expect(new Set(texts.map((b) => b.bg)).size).toBe(6);
    expect(langBadge("Dockerfile")?.text).toBe("DK");
    expect(langBadge("Cargo.toml")?.text).toBe("RS");
    expect(langBadge("photo.png")).toBeNull();
  });

  it("falls back to a plain icon for other files", () => {
    expect(plainFileIcon("a.png").displayName ?? plainFileIcon("a.png").name).toBeTruthy();
    expect(plainFileIcon("data.xlsx")).not.toBe(plainFileIcon("notes.zip"));
  });
});
