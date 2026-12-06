/**
 * Turkish names in English speech: Kokoro reads "Yiğit" as "Yijit" (it has no ğ). These spellings
 * make the English voice say them the Turkish way. Whole words only, case kept for the first letter.
 */
const RESPELL: ReadonlyArray<[RegExp, string]> = [
  [/\bYi[ğg]it\b/giu, "Yee-it"],
  [/\bG[üu]m[üu][şs]\b/giu, "Gue-mush"],
];

export function respellForEnglish(text: string): string {
  let out = text;
  for (const [re, say] of RESPELL) out = out.replace(re, say);
  return out;
}
