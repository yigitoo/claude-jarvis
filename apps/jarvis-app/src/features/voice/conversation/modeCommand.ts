import type { TaskMode } from "@superskill/protocol";

/**
 * A spoken mode switch: "full moda geç", "tam yetki", "/full", "switch to build mode",
 * "salt okunur moddan çık". Returns the mode to switch to, or null when the words are not one.
 * Only short utterances count, so "full access ile şunu yap ..." stays a request.
 */
const MODES: [TaskMode, RegExp][] = [
  // Never bare "tam": "tam ekran yap" must not hand the agent full access.
  ["full", /(?:^|\s|\/)(?:(?:full(?: access)?|full yetki|tam yetki(?:ye|li)?|tam erişim(?:e)?)(?:\s?mod(?:u|una|a|e)?)?|tam\s?mod(?:u|una|a|e)?)(?=\s|$|[.!,])/i],
  ["build", /(?:^|\s|\/)build(?:\s?mod(?:u|una|a|e)?)?(?=\s|$|[.!,])/i],
  ["plan", /(?:^|\s)plan\s?mod(?:u|una|a|e)?(?=\s|$|[.!,])|^\/plan\b/i],
  ["ask", /(?:^|\s|\/)(?:ask(?:\s?mod(?:u|una|a|e)?)?|salt okunur(?:\s?mod(?:u|una|a|e)?)?)(?=\s|$|[.!,])/i],
];
// Unicode-aware word edges: \b would never match after "ç" ("tam yetkiye geç").
const SWITCH = /(?<![\p{L}\p{N}])(?:geç|al|aç|kullan|yap|switch|go|use|turn on|mode|moda|moduna|modu|mod)(?![\p{L}\p{N}])/iu;
const LEAVE_READ_ONLY = /salt okunur(?:\s?mod(?:dan)?)? (?:çık|kapat)|(?:leave|exit) (?:read[- ]only|ask)(?: mode)?/i;
const MAX_WORDS = 6;

export function spokenMode(text: string, fallbackWork: TaskMode = "build"): TaskMode | null {
  const t = text.trim().replace(/^(?:hey |ok )?jarvis[, ]+/i, "").replace(/[.!?]+$/, "");
  if (!t || t.split(/\s+/).length > MAX_WORDS) return null;
  if (LEAVE_READ_ONLY.test(t)) return fallbackWork === "ask" ? "build" : fallbackWork;
  const bare = t.startsWith("/") || t.split(/\s+/).length <= 2;
  for (const [mode, re] of MODES) if (re.test(t) && (bare || SWITCH.test(t))) return mode;
  return null;
}
