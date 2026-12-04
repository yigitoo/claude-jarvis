/**
 * Kokoro-82M languages and voices.
 *
 * Sources (checked 2026-12-04):
 * - Voices and languages: https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md
 *   (American English, British English, Japanese, Mandarin Chinese, Spanish, French, Hindi,
 *   Italian, Brazilian Portuguese; no Turkish).
 * - Voice files shipped with the MLX weights: https://huggingface.co/mlx-community/Kokoro-82M-bf16/tree/main/voices
 * - lang_code letters and aliases: mlx_audio/tts/models/kokoro/pipeline.py (LANG_CODES, ALIASES)
 *   in https://github.com/Blaizzy/mlx-audio
 */

/** Kokoro's one-letter lang_code, as mlx-audio's KokoroPipeline takes it. */
export type KokoroLangCode = "a" | "b" | "e" | "f" | "h" | "i" | "p" | "j" | "z";

/** BCP-47 tags the daemon reports and accepts, with the lang_code each one maps to. */
export const KOKORO_LANGUAGES: Readonly<Record<string, KokoroLangCode>> = {
  en: "a",
  "en-US": "a",
  "en-GB": "b",
  es: "e",
  fr: "f",
  hi: "h",
  it: "i",
  pt: "p",
  "pt-BR": "p",
  ja: "j",
  zh: "z",
};

/** Every voice in mlx-community/Kokoro-82M-bf16/voices; the first letter is its lang_code, the second its gender. */
export const KOKORO_VOICES = [
  "af_alloy", "af_aoede", "af_bella", "af_heart", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky",
  "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa",
  "bf_alice", "bf_emma", "bf_isabella", "bf_lily", "bm_daniel", "bm_fable", "bm_george", "bm_lewis",
  "ef_dora", "em_alex", "em_santa", "ff_siwis", "hf_alpha", "hf_beta", "hm_omega", "hm_psi", "if_sara", "im_nicola",
  "jf_alpha", "jf_gongitsune", "jf_nezumi", "jf_tebukuro", "jm_kumo", "pf_dora", "pm_alex", "pm_santa",
  "zf_xiaobei", "zf_xiaoni", "zf_xiaoxiao", "zf_xiaoyi", "zm_yunjian", "zm_yunxi", "zm_yunxia", "zm_yunyang",
] as const;

/** British male, grade C in VOICES.md (with bm_fable the best-graded British male): fits "Jarvis". */
export const DEFAULT_KOKORO_VOICE = "bm_george";
export const DEFAULT_KOKORO_MODEL = "mlx-community/Kokoro-82M-bf16";

/** Voice used when the requested language differs from the configured voice's language (male where one exists). */
const LANGUAGE_DEFAULT_VOICE: Readonly<Record<KokoroLangCode, string>> = {
  a: "am_michael",
  b: "bm_george",
  e: "em_alex",
  f: "ff_siwis",
  h: "hm_omega",
  i: "im_nicola",
  p: "pm_alex",
  j: "jm_kumo",
  z: "zm_yunxi",
};

const isLangCode = (c: string): c is KokoroLangCode => c in LANGUAGE_DEFAULT_VOICE;

/** lang_code of a voice id ("bm_george" -> "b"), or null when the prefix is not a Kokoro language. */
export function voiceLangCode(voice: string): KokoroLangCode | null {
  const c = voice.charAt(0);
  return isLangCode(c) ? c : null;
}

/**
 * lang_code for a BCP-47 tag, or null when Kokoro cannot speak it (Turkish, German, ...).
 * Plain "en" follows the voice (a British voice speaks British English).
 */
export function kokoroLangCode(lang: string, voice: string): KokoroLangCode | null {
  const [base = "", region] = lang.toLowerCase().split("-");
  if (base === "en") {
    if (region === "gb") return "b";
    if (region === "us") return "a";
    // en, or an English region Kokoro has no voice for (en-AU): British only with a British voice.
    return voiceLangCode(voice) === "b" ? "b" : "a";
  }
  const exact = Object.entries(KOKORO_LANGUAGES).find(([k]) => k.toLowerCase() === lang.toLowerCase())?.[1];
  if (exact) return exact;
  // Kokoro's Portuguese is Brazilian: pt-PT is not offered. Other regions of a supported language are.
  if (base === "pt" || !region) return null;
  return KOKORO_LANGUAGES[base] ?? null;
}

export interface KokoroVoiceChoice {
  voice: string;
  langCode: KokoroLangCode;
}

/**
 * Voice and lang_code for a request. Without `lang` the voice's own language is spoken. When the
 * voice does not speak `lang` (bm_george asked for French), that language's default voice is used.
 * Returns null when Kokoro has no voice for `lang`: the caller tells the app to fall back.
 */
export function chooseKokoroVoice(voice: string, lang: string | undefined): KokoroVoiceChoice | null {
  const own = voiceLangCode(voice);
  if (!lang || lang === "auto") return own ? { voice, langCode: own } : null;
  const langCode = kokoroLangCode(lang, voice);
  if (!langCode) return null;
  const english = (c: KokoroLangCode | null): boolean => c === "a" || c === "b";
  // An English voice reads either English variant; any other mismatch takes that language's voice.
  if (own === langCode || (english(own) && english(langCode))) return { voice, langCode };
  return { voice: LANGUAGE_DEFAULT_VOICE[langCode], langCode };
}
