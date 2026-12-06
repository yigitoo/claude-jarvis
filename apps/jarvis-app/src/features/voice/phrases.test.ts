import { describe, expect, it } from "vitest";
import { spokenMode } from "./conversation/modeCommand";
import { isCancelCommand } from "./conversation/cancelCommand";
import { quickIntent } from "./conversation/quickAnswer";
import { isStopCommand } from "./stopWords";
import { VOICE_PHRASES } from "./phrases";

describe("VOICE_PHRASES", () => {
  it("lists only phrases Jarvis really acts on", () => {
    for (const p of VOICE_PHRASES) {
      for (const said of [p.tr, p.en]) {
        const heard = quickIntent(said) !== null || isCancelCommand(said) || isStopCommand(said) || spokenMode(said, "ask") !== null;
        expect(heard, `${p.what}: "${said}"`).toBe(true);
      }
    }
  });
});
