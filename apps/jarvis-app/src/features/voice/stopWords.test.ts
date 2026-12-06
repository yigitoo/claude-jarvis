import { describe, expect, it } from "vitest";
import { isStopCommand } from "./stopWords";

describe("isStopCommand", () => {
  it("hears stop in Turkish and English, with or without the name", () => {
    for (const t of ["sus", "Sus!", "Jarvis sus", "tamam yeter", "dur artık", "kes sesini", "shut up", "Okay, stop.", "Jarvis, be quiet please", "that's enough"]) expect(isStopCommand(t), t).toBe(true);
  });
  it("ignores stop words inside a longer sentence (Jarvis's own voice through the mic)", () => {
    for (const t of ["stop the dev server and restart it", "bu fonksiyon dur demeden çalışıyor", "", "susam"]) expect(isStopCommand(t), t).toBe(false);
  });
});
