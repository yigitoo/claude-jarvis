import { useEffect, useState } from "react";

/** The parts of SpeechSynthesisVoice the ranking reads (plain objects in tests). */
export type VoiceInfo = Pick<SpeechSynthesisVoice, "voiceURI" | "name" | "lang" | "localService" | "default">;

/** macOS / iOS novelty and legacy voices: fun, but not for reading answers. */
const NOVELTY = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical)\b/i;
const LEGACY = /\b(fred|junior|ralph|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley)\b/i;

const norm = (lang: string) => lang.replace("_", "-").toLowerCase();
const base = (lang: string) => norm(lang).split("-")[0]!;

/** Whether a voice speaks `lang` (same base language: "tr-TR" matches "tr"). */
export const voiceSpeaks = (v: Pick<VoiceInfo, "lang">, lang: string): boolean => base(v.lang) === base(lang);

/**
 * How good a voice is for reading replies in `lang`: the exact locale, then quality markers
 * (Apple's Premium / Enhanced and Siri voices, Microsoft's Natural ones), then on-device over
 * network voices. Novelty voices sink to the bottom.
 */
export function scoreVoice(v: VoiceInfo, lang: string): number {
  let score = norm(v.lang) === norm(lang) ? 3 : 1;
  if (/premium/i.test(v.name)) score += 6;
  else if (/enhanced|siri/i.test(v.name)) score += 5;
  else if (/natural|neural/i.test(v.name)) score += 4;
  if (v.localService) score += 2;
  if (/^google\b/i.test(v.name)) score += 1;
  if (v.default) score += 0.5;
  if (NOVELTY.test(v.name)) score -= 20;
  else if (LEGACY.test(v.name)) score -= 4;
  return score;
}

/** The voices that speak `lang`, best first. */
export function rankVoices<V extends VoiceInfo>(voices: readonly V[], lang: string): V[] {
  return voices
    .filter((v) => voiceSpeaks(v, lang))
    .map((v) => ({ v, s: scoreVoice(v, lang) }))
    .sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name))
    .map(({ v }) => v);
}

/** The user's chosen voice when it still exists and speaks `lang`, else the best one; null = the browser's default. */
export function pickVoice<V extends VoiceInfo>(voices: readonly V[], lang: string, preferredUri?: string | null): V | null {
  const chosen = preferredUri ? voices.find((v) => v.voiceURI === preferredUri && voiceSpeaks(v, lang)) : undefined;
  return chosen ?? rankVoices(voices, lang)[0] ?? null;
}

/** A shorter label for pickers: "Yelda (Enhanced)" rather than "Yelda (Enhanced) (tr-TR)". */
export const voiceLabel = (v: VoiceInfo): string => v.name.replace(/\s*\([a-z]{2,3}[-_][A-Za-z]{2,4}\)\s*$/, "").trim() || v.name;

export const hasSpeechSynthesis = (): boolean => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

export function listVoices(): SpeechSynthesisVoice[] {
  return hasSpeechSynthesis() ? speechSynthesis.getVoices() : [];
}

/** The browser's voices; Chrome loads them late and announces them with "voiceschanged". */
export function useBrowserVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState(listVoices);
  useEffect(() => {
    if (!hasSpeechSynthesis()) return;
    const update = () => setVoices(listVoices());
    update();
    speechSynthesis.addEventListener?.("voiceschanged", update);
    return () => speechSynthesis.removeEventListener?.("voiceschanged", update);
  }, []);
  return voices;
}
