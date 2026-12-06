import { describe, expect, it } from "vitest";
import { fileIconId, folderIconId } from "./fileIcons";

describe("file icons (Material Icon Theme)", () => {
  it("gives each language its own icon", () => {
    const ids = ["a.dart", "a.go", "a.rs", "a.js", "a.ts", "a.py"].map((n) => fileIconId(n).dark);
    expect(ids).toEqual(["dart", "go", "rust", "javascript", "typescript", "python"]);
  });

  it("matches exact file names before extensions, and the longest extension first", () => {
    expect(fileIconId("package.json").dark).toBe("nodejs");
    expect(fileIconId("Dockerfile").dark).toBe("docker");
    expect(fileIconId("index.d.ts").dark).toBe("typescript-def");
    expect(fileIconId("App.tsx").dark).toBe("react_ts");
    expect(fileIconId("no-such-kind.qqq").dark).toBe("file");
  });

  it("uses named folder icons and their open variants", () => {
    expect(folderIconId("src", false).dark).toBe("folder-src");
    expect(folderIconId("src", true).dark).toBe("folder-src-open");
    expect(folderIconId("whatever", false).dark).toBe("folder");
    expect(folderIconId("whatever", true).dark).toBe("folder-open");
  });
});
