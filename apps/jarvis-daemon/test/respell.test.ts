import { describe, expect, it } from "vitest";
import { respellForEnglish } from "../src/speech/tts/respell.js";

describe("respellForEnglish", () => {
  it("spells Yiğit so the English voice does not say Yijit", () => {
    expect(respellForEnglish("Good morning, Yiğit.")).toBe("Good morning, Yee-it.");
    expect(respellForEnglish("yigit")).toBe("Yee-it");
  });
  it("leaves other words alone", () => {
    expect(respellForEnglish("Yiğitler")).toBe("Yiğitler");
  });
});
