/**
 * Whether a spoken turn asks Jarvis to do work (change files, run things), rather than to
 * answer. Voice turns are read-only "ask" tasks unless this says yes: a question never changes
 * anything, and saying "fix it" or "evet, yap" is explicit enough to act on.
 */
const EN_VERBS =
  "build|fix|implement|add|create|write|refactor|rewrite|change|update|upgrade|remove|delete|rename|move|commit|push|merge|deploy|release|install|run|rerun|start|stop|restart|open|close|make|set up|setup|generate|migrate|bump|revert|apply|edit|replace|format|lint|test";
const EN_LEAD = String.raw`^(?:(?:hey |ok |okay )?jarvis[, ]+)?(?:please |now |then |so |and |also )*(?:(?:can|could|would|will) you (?:please )?|go ahead and |let'?s |i want you to |i need you to )?`;
const EN_IMPERATIVE = new RegExp(`${EN_LEAD}(?:${EN_VERBS})\\b`, "i");
/** "..., and open a PR", "then run the tests": a work verb after a clause break. */
const EN_CHAINED = new RegExp(`(?:,|\\band then\\b|\\bthen\\b|\\band\\b) (?:please )?(?:${EN_VERBS})\\b (?:a|an|the|it|them|this|that|my|our|those|these)\\b`, "i");
/** Confirming the offer Jarvis made in ask mode. */
const EN_CONFIRM = /^(?:yes|yeah|yep|sure|ok(?:ay)?|go ahead|do it|please do|sounds good)\b[\s,.!]*(?:do it|go ahead|please|make it so|ship it)?[\s.!]*$/i;

/** Turkish imperative (or polite "-r mısın") stems that mean work; Turkish puts the verb last. */
const TR_STEMS = "yap|düzelt|ekle|oluştur|yaz|sil|kaldır|değiştir|güncelle|çalıştır|kur|yükle|aç|kapat|başlat|durdur|taşı|yeniden adlandır|commit(?:le)?|push(?:la)?|gönder|uygula|onar|derle";
const TR_WORK = new RegExp(`(?:^|\\s)(?:${TR_STEMS})(?:ar|er|ır|ir|ur|ür|r)?(?:\\s?(?:mısın|misin|musun|müsün|abilir misin|ebilir misin))?(?:\\s?(?:lütfen|hemen))?[\\s.!?]*$`, "i");
/** A polite request anywhere in the sentence ("uygulamayı açar mısın? ..."): Turkish adds after-thoughts. */
const TR_ASK_WORK = new RegExp(`(?:^|\\s)(?:${TR_STEMS})(?:ar|er|ır|ir|ur|ür|r|abilir|ebilir)?\\s?(?:mısın|misin|musun|müsün)\\b`, "i");
const TR_CONFIRM = /^(?:evet|tamam|olur|peki|tam modda yap|full(?: access)? ile yap)\b[\s,.!]*(?:yap|devam et|başla|uygula|tam modda yap)?[\s.!]*$/i;

export function wantsWork(text: string, hasThread = false): boolean {
  const t = text.trim();
  if (!t) return false;
  if (hasThread && (EN_CONFIRM.test(t) || TR_CONFIRM.test(t))) return true;
  if (TR_ASK_WORK.test(t)) return true;
  if (/\?\s*$/.test(t) && !/(?:mısın|misin|musun|müsün)\s*\?\s*$/i.test(t) && !/^(?:(?:can|could|would|will) you)\b/i.test(t)) return false;
  return EN_IMPERATIVE.test(t) || EN_CHAINED.test(t) || TR_WORK.test(t) || TR_ASK_WORK.test(t);
}
