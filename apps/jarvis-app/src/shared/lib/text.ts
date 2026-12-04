const TURKISH_FOLD: Record<string, string> = { ı: "i", İ: "i", ç: "c", ğ: "g", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

/**
 * Case- and diacritic-insensitive form for matching spoken phrases.
 * "Spotify'ı aç" and "spotifyi ac" both become "spotifyi ac".
 */
export function normalizeSpoken(input: string): string {
  return input
    .replace(/[ıİçğöşüâîû]/gi, (ch) => TURKISH_FOLD[ch] ?? TURKISH_FOLD[ch.toLowerCase()] ?? ch)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Same, with spaces removed: recognizers disagree on where words split ("spotify ı" vs "spotify'ı"). */
export const compactSpoken = (input: string): string => normalizeSpoken(input).replace(/\s+/g, "");
