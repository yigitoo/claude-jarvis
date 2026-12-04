/**
 * Kokoro voice ids as words: "bm_george" -> "George · British male". The first letter is the
 * language (Kokoro's lang_code), the second the gender.
 */
const ACCENT: Record<string, { label: string; lang: string }> = {
  a: { label: "American", lang: "en" },
  b: { label: "British", lang: "en" },
  e: { label: "Spanish", lang: "es" },
  f: { label: "French", lang: "fr" },
  h: { label: "Hindi", lang: "hi" },
  i: { label: "Italian", lang: "it" },
  p: { label: "Portuguese", lang: "pt" },
  j: { label: "Japanese", lang: "ja" },
  z: { label: "Mandarin", lang: "zh" },
};

/** "bm_george" -> "George". */
export function kokoroVoiceName(id: string): string {
  const name = id.split("_")[1] ?? id;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function kokoroVoiceLabel(id: string): string {
  const [prefix = "", name = id] = id.split("_");
  const accent = ACCENT[prefix[0] ?? ""]?.label;
  const gender = prefix[1] === "f" ? "female" : prefix[1] === "m" ? "male" : "";
  const title = name.charAt(0).toUpperCase() + name.slice(1);
  return accent ? `${title} · ${accent} ${gender}`.trim() : id;
}

/** Voices that speak `lang`'s base language; English ones when Kokoro has none for it (Turkish). */
export function kokoroVoicesFor(voices: readonly string[], lang: string): string[] {
  const base = lang.split("-")[0]!.toLowerCase();
  const match = (want: string) => voices.filter((v) => ACCENT[v[0] ?? ""]?.lang === want);
  const own = match(base);
  return own.length ? own : match("en");
}
