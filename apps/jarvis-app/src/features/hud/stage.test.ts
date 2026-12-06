import { describe, expect, it } from "vitest";
import { STAGE_MAX, staged, vtName } from "./stage";

describe("hud stage", () => {
  it("puts the new artifact first and keeps at most STAGE_MAX", () => {
    let l: string[] = [];
    for (const id of ["a", "b", "c", "d"]) l = staged(l, id);
    expect(l).toEqual(["d", "c", "b"]);
    expect(l.length).toBe(STAGE_MAX);
  });
  it("promotes one already on stage instead of duplicating it", () => {
    expect(staged(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
  });
  it("makes safe transition names", () => {
    expect(vtName("hud-art", "art_01:x")).toBe("hud-art-art-01-x");
  });
});
