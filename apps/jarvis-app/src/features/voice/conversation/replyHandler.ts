import { isTerminalTaskStatus, speakableText } from "@superskill/protocol";
import { isFresh } from "../../../shared/lib/freshness";
import { getSettings, speechLang } from "../../settings/store";
import type { EventHandler } from "../../live/types";
import { speaker } from "../tts/speaker";
import { finishVoiceTurn } from "./thread";

/**
 * Step 5 of the voice loop: when a voice turn's task finishes, Jarvis reads the spoken part
 * of the result (speakableText: the summary before the first heading, without markdown or
 * code) in the language the question was asked in. Typed tasks are read only with "Read
 * typed tasks aloud" on.
 */
export const replyHandler: EventHandler = (e, { deviceId }) => {
  if (e.type !== "task.updated" || !isTerminalTaskStatus(e.task.status)) return;
  const voiceLang = finishVoiceTurn(e.task.id);
  if (e.task.status !== "succeeded" || !e.task.result || !isFresh(e.at)) return;
  const s = getSettings();
  if (voiceLang === null && !(s.speakResults && e.task.createdBy === deviceId)) return;
  const text = speakableText(e.task.result);
  if (text) void speaker.speak(text, voiceLang ?? speechLang(s));
};
