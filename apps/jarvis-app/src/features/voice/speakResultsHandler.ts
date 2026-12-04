import { isFresh } from "../../shared/lib/freshness";
import { markdownToSpeech } from "../../shared/lib/markdown";
import { getSettings, speechLang } from "../settings/store";
import type { EventHandler } from "../live/types";
import { speak } from "./speech";


export const speakResultsHandler: EventHandler = (e, { deviceId }) => {
  if (e.type !== "task.updated" || e.task.status !== "succeeded" || !e.task.result) return;
  const s = getSettings();
  if (!s.speakResults || e.task.createdBy !== deviceId) return;
  if (!isFresh(e.at)) return;
  speak(markdownToSpeech(e.task.result), speechLang(s));
};
