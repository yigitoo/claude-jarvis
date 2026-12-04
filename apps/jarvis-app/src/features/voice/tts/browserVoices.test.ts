import { describe, expect, it } from "vitest";
import { pickVoice, rankVoices, voiceLabel, type VoiceInfo } from "./browserVoices";

const v = (name: string, lang: string, localService = true, isDefault = false): VoiceInfo => ({ voiceURI: `uri:${name}`, name, lang, localService, default: isDefault });

const voices = [
  v("Samantha", "en-US", true, true),
  v("Yelda", "tr-TR"),
  v("Google Türkçe", "tr-TR", false),
  v("Yelda (Enhanced)", "tr-TR"),
  v("Bubbles", "tr-TR"),
  v("Microsoft Emel Online (Natural) - Turkish (Turkey)", "tr_TR", false),
  v("Daniel", "en-GB"),
];

describe("browser voices", () => {
  it("ranks Turkish voices best first: enhanced on-device, then natural, never novelty", () => {
    const ranked = rankVoices(voices, "tr-TR").map((x) => x.name);
    expect(ranked[0]).toBe("Yelda (Enhanced)");
    expect(ranked).not.toContain("Samantha");
    expect(ranked.at(-1)).toBe("Bubbles");
    expect(ranked.indexOf("Yelda")).toBeLessThan(ranked.indexOf("Google Türkçe"));
  });

  it("matches the base language when the region differs", () => {
    expect(pickVoice(voices, "tr")?.name).toBe("Yelda (Enhanced)");
    expect(pickVoice(voices, "en-GB")?.name).toBe("Daniel");
  });

  it("honours the user's choice while it speaks the language", () => {
    expect(pickVoice(voices, "tr-TR", "uri:Google Türkçe")?.name).toBe("Google Türkçe");
    // A stale choice for another language is ignored.
    expect(pickVoice(voices, "tr-TR", "uri:Samantha")?.name).toBe("Yelda (Enhanced)");
    expect(pickVoice([], "tr-TR")).toBeNull();
  });

  it("labels voices without a trailing locale", () => {
    expect(voiceLabel(v("Yelda (tr-TR)", "tr-TR"))).toBe("Yelda");
    expect(voiceLabel(v("Yelda (Enhanced)", "tr-TR"))).toBe("Yelda (Enhanced)");
  });
});
