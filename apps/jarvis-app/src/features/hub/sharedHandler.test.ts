import { describe, expect, it } from "vitest";
import { sharedHref, sharedText } from "./sharedHandler";

const e = { type: "shared", kind: "brain", id: "team/decisions/release", title: "Release", by: "efe", byName: "Efe", seq: 1, at: new Date().toISOString() } as const;

describe("shared notices", () => {
  it("says who shared what, and links to it", () => {
    expect(sharedText(e)).toEqual({ title: "Efe saved to team memory", body: "Release" });
    expect(sharedHref(e)).toBe("#/brain/team%2Fdecisions%2Frelease");
    expect(sharedHref({ ...e, kind: "artifact", id: "art_1" })).toBe("#/hub");
  });
});
