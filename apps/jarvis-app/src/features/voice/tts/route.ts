import { ttsSupportsLanguage, type TtsStatus } from "@superskill/protocol";
import { ApiError } from "../../../shared/api/errors";
import type { SpeakReplies } from "../../settings/store";

/** Who speaks a reply: Kokoro on the computer, this device's speechSynthesis, or nobody. */
export type ReplyRoute = "kokoro" | "browser" | "off";

const HTTP_UNPROCESSABLE = 422;
const HTTP_UNAVAILABLE = 503;

/**
 * The fallback decision. "off" stays silent; Kokoro speaks only when the user chose it and the
 * computer says it can speak this language right now (ttsSupportsLanguage: ready, and the
 * language listed). Everything else, Turkish above all, goes to speechSynthesis.
 */
export function chooseReplyRoute(pref: SpeakReplies, status: TtsStatus | null | undefined, lang: string): ReplyRoute {
  if (pref === "off") return "off";
  if (pref === "kokoro" && status && ttsSupportsLanguage(status, lang)) return "kokoro";
  return "browser";
}

/**
 * A synthesis failure that will repeat for every sentence (Kokoro not running, language not
 * spoken, the computer unreachable): the rest of the reply goes to speechSynthesis without
 * asking again. A 502 tts_failed is about one sentence; only that one falls back.
 */
export function isDaemonDown(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  return e.isNetwork || e.status === HTTP_UNAVAILABLE || e.status === HTTP_UNPROCESSABLE;
}

/** Normal reply languages with their usual region, for speechSynthesis voice matching. */
const REGION: Record<string, string> = { tr: "tr-TR", en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", it: "it-IT", pt: "pt-BR", ja: "ja-JP", zh: "zh-CN", hi: "hi-IN" };

/**
 * The language to speak a reply in: what the transcription heard (Turkish question, Turkish
 * answer), keeping the app's region when the base language agrees ("tr" + "tr-TR" -> "tr-TR").
 */
export function replyLanguage(heard: string | null | undefined, appLang: string): string {
  const base = (l: string) => l.split("-")[0]!.toLowerCase();
  if (!heard || heard === "auto" || base(heard) === base(appLang)) return appLang;
  return heard.includes("-") ? heard : (REGION[base(heard)] ?? heard);
}

const TR_LETTERS = /[ğĞışŞİçÇöÖüÜ]/g;
const TR_WORDS = /(?:^|[\s,.;:!?"'(])(ve|bir|bu|şu|için|ile|değil|ama|çok|daha|gibi|var|yok|mı|mi|mu|mü|ben|sen|evet|hayır|şimdi|sonra|olarak|olan)(?=[\s,.;:!?"')]|$)/giu;
const EN_WORDS = /(?:^|[\s,.;:!?"'(])(the|and|is|are|you|your|to|of|it|that|this|with|for|have|what|i'm|i|can|will|not)(?=[\s,.;:!?"')]|$)/gi;

/**
 * The language a reply is written in, from its own text: Turkish if it reads Turkish (its
 * letters and small words), English if it reads English, otherwise `fallback`. So a Turkish
 * answer goes to the Turkish voice even when the app or the transcription said English, and
 * the reverse.
 */
export function textLanguage(text: string, fallback: string): string {
  const base = fallback.split("-")[0]!.toLowerCase();
  const sample = text.slice(0, 2000);
  const tr = (sample.match(TR_LETTERS)?.length ?? 0) + 2 * (sample.match(TR_WORDS)?.length ?? 0);
  const en = 2 * (sample.match(EN_WORDS)?.length ?? 0);
  // 3: a name like "Yiğit" (2 letters) in an English reply is not enough to switch.
  if (tr >= 3 && tr > en) return base === "tr" ? fallback : "tr-TR";
  if (en >= 6 && tr < 2) return base === "en" ? fallback : "en-US";
  return fallback;
}
