import { isTerminalTaskStatus, speakableText } from "@superskill/protocol";
import { FULL_HUD_ROUTE } from "../../hud/fullscreen";
import { isFresh } from "../../../shared/lib/freshness";
import { getSettings, speechLang } from "../../settings/store";
import type { EventHandler } from "../../live/types";
import { speaker } from "../tts/speaker";
import { finishVoiceTurn } from "./thread";

/** Tasks whose result was already read aloud (bounded: the oldest are forgotten first). */
const spoken = new Set<string>();
const SPOKEN_MEMORY = 200;

/**
 * A task's result is read once. A finished task is published again when it is renamed, pinned or
 * archived, and a reconnect can replay the event: each of those read the whole reply again.
 */
export function claimReply(taskId: string): boolean {
  if (spoken.has(taskId)) return false;
  spoken.add(taskId);
  if (spoken.size > SPOKEN_MEMORY) spoken.delete(spoken.values().next().value as string);
  return true;
}

/** Tests: forget which replies were read. */
export function resetSpokenReplies(): void {
  spoken.clear();
}

/**
 * Step 5 of the voice loop: when a voice turn's task finishes, Jarvis reads the spoken part
 * of the result (speakableText: the summary before the first heading, without markdown or
 * code) in the language the question was asked in. Typed tasks are read with "Read typed
 * tasks aloud" on, or when asked from the HUD.
 */
const onHud = () => typeof location !== "undefined" && location.hash.replace(/^#/, "").startsWith(FULL_HUD_ROUTE);

export const replyHandler: EventHandler = (e, { deviceId }) => {
  if (e.type !== "task.updated" || !isTerminalTaskStatus(e.task.status)) return;
  const voiceLang = finishVoiceTurn(e.task.id);
  if (e.task.status !== "succeeded" || !e.task.result || !isFresh(e.at)) return;
  const s = getSettings();
  const mine = e.task.createdBy === deviceId;
  // In the HUD everything is a conversation: a typed question is answered out loud too.
  if (voiceLang === null && !(mine && (s.speakResults || onHud()))) return;
  const text = speakableText(e.task.result);
  if (text && claimReply(e.task.id)) void speaker.speak(text, voiceLang ?? speechLang(s));
};
