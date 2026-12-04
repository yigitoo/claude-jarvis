import { describe, expect, it } from "vitest";
import { fitWithin } from "./snapshot";

describe("fitWithin", () => {
  it("scales the long side down to the limit, keeping the aspect ratio", () => {
    expect(fitWithin(4032, 3024, 1568)).toEqual({ width: 1568, height: 1176 });
    expect(fitWithin(1080, 1920, 1568)).toEqual({ width: 882, height: 1568 });
  });

  it("never upscales", () => {
    expect(fitWithin(640, 480, 1568)).toEqual({ width: 640, height: 480 });
  });
});
