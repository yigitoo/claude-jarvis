import type { Action } from "@superskill/protocol";
import { compactSpoken } from "../../shared/lib/text";

/**
 * Find the action whose phrase (or name) matches the whole utterance, ignoring case,
 * Turkish diacritics, punctuation and word splits. Exact match only: a task prompt that
 * merely mentions "spotify" must never trigger it.
 */
export function matchAction(actions: readonly Action[], transcript: string): Action | null {
  const said = compactSpoken(transcript);
  if (!said) return null;
  for (const action of actions) {
    const candidates = [...action.phrases, action.name];
    if (candidates.some((p) => compactSpoken(p) === said)) return action;
  }
  return null;
}
