import { markdownToSpeech } from "../../shared/lib/markdown";
import { getSettings, speechLang } from "../settings/store";
import type { EventHandler } from "../live/types";
import { speak } from "./speech";

/** Ignore replayed history after a reconnect: only speak fresh results. */
const FRESH_EVENT_MS = 30_000;

export const speakResultsHandler: EventHandler = (e, { deviceId }) => {
  if (e.type !== "task.updated" || e.task.status !== "succeeded" || !e.task.result) return;
  const s = getSettings();
  if (!s.speakResults || e.task.createdBy !== deviceId) return;
  if (Date.now() - Date.parse(e.at) > FRESH_EVENT_MS) return;
  speak(markdownToSpeech(e.task.result), speechLang(s));
};
