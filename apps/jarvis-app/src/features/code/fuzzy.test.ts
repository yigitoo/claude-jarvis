import { describe, expect, it } from "vitest";
import { fuzzyFilter, fuzzyScore } from "./fuzzy";

describe("quick open matching", () => {
  it("matches characters in order and rejects the rest", () => {
    expect(fuzzyScore("src/app/Routes.tsx", "rts")).not.toBeNull();
    expect(fuzzyScore("src/app/Routes.tsx", "zzz")).toBeNull();
  });

  it("ranks file-name matches above folder matches", () => {
    const paths = ["routes/index.ts", "src/app/Routes.tsx", "lib/other.ts"];
    expect(fuzzyFilter(paths, "routes")[0]!.path).toBe("src/app/Routes.tsx");
  });

  it("prefers a name prefix and shorter paths", () => {
    const r = fuzzyFilter(["a/b/c/deep/config.ts", "config.ts", "src/myconfig.ts"], "config");
    expect(r[0]!.path).toBe("config.ts");
  });

  it("returns the first paths for an empty query", () => {
    expect(fuzzyFilter(["a", "b", "c"], "", 2).map((x) => x.path)).toEqual(["a", "b"]);
  });
});
