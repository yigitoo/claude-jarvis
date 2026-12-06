import type { Task, TaskMode } from "@superskill/protocol";
import { speechLang, getSettings } from "../../settings/store";
import { replyLanguage } from "../tts/route";
import { wantsWork } from "./intent";

/**
 * The spoken conversation: each voice turn is a task that continues the previous one
 * (continueTaskId), so Jarvis keeps the thread. A pause longer than THREAD_IDLE_MS, or another
 * workspace, starts a new thread. Turns remember the language they were asked in, so the
 * answer is spoken in it.
 */
export const THREAD_IDLE_MS = 10 * 60_000;

interface Turn {
  taskId: string;
  workspaceId: string;
  lang: string;
  /** When the turn was asked or last answered. */
  at: number;
}

let last: Turn | null = null;
/** While a HUD is open, every request (typed or spoken) is one chat: its latest turn here. */
let hud: { open: number; chat: { taskId: string; workspaceId: string } | null } = { open: 0, chat: null };

/** A HUD opened: from here until it closes, requests continue one chat. Returns its close. */
export function openHudSession(): () => void {
  if (hud.open === 0) hud = { open: 0, chat: null };
  hud.open += 1;
  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    hud.open = Math.max(0, hud.open - 1);
    if (hud.open === 0) hud = { open: 0, chat: null };
  };
}

export const hudSessionOpen = (): boolean => hud.open > 0;

/** A request was created: inside a HUD session it is now the chat the next one continues. */
export function noteCreatedTurn(task: Pick<Task, "id" | "workspaceId">): void {
  if (hud.open > 0) hud.chat = { taskId: task.id, workspaceId: task.workspaceId };
}
const pending = new Map<string, Turn>();
let heard: string | null = null;

/** The transcription's language for the turn being recorded ("tr"); set by the speech engine. */
export function noteHeardLanguage(lang: string | null | undefined): void {
  heard = lang ?? null;
}

interface VoiceRequestFields {
  workspaceId: string;
  prompt: string;
  mode?: TaskMode;
  source?: "text" | "voice";
  continueTaskId?: string;
}

function liveThread(workspaceId: string, now: number): { taskId: string } | null {
  // The HUD's chat holds for as long as the HUD stays open, however long the pause.
  if (hud.open > 0) return hud.chat && hud.chat.workspaceId === workspaceId ? hud.chat : null;
  return last && last.workspaceId === workspaceId && now - last.at < THREAD_IDLE_MS ? last : null;
}

/**
 * A voice turn's request: the user's mode when it is Full; otherwise "ask" unless the words ask for work (then the mode the user chose,
 * as for typed tasks; the Settings mode when the request came from a follow-up to an ask
 * turn), continuing the conversation's thread. Typed requests pass unchanged.
 */
export function voiceTurnRequest<R extends VoiceRequestFields>(req: R, now = Date.now()): R & Pick<VoiceRequestFields, "mode" | "continueTaskId"> {
  if (req.source !== "voice") {
    // Typed in a HUD: the same chat as everything else said or typed there.
    const chat = req.continueTaskId ? null : hud.open > 0 ? liveThread(req.workspaceId, now) : null;
    return chat ? { ...req, continueTaskId: chat.taskId } : req;
  }
  const thread = liveThread(req.workspaceId, now);
  // A follow-up to an earlier (ask) voice turn carries "ask"; asking for work means the user's mode.
  const workMode: TaskMode = req.mode && req.mode !== "ask" ? req.mode : getSettings().mode;
  // Full access is a choice the user made on purpose (/full, "full moda geç"): every voice turn
  // gets it, so "open YouTube on the PC" is never second-guessed by the work-verb check (which a
  // misheard "OpenYouTube" slips past). Otherwise talk stays read-only until it asks for work.
  const mode: TaskMode = workMode === "full" || wantsWork(req.prompt, thread !== null) ? workMode : "ask";
  const continueTaskId = req.continueTaskId ?? thread?.taskId;
  return { ...req, mode, ...(continueTaskId ? { continueTaskId } : {}) };
}

/** A voice turn was created: it is now the thread's latest, and its reply will be spoken. */
export function rememberVoiceTurn(task: Pick<Task, "id" | "workspaceId">, now = Date.now()): void {
  const turn: Turn = { taskId: task.id, workspaceId: task.workspaceId, lang: replyLanguage(heard, speechLang(getSettings())), at: now };
  heard = null;
  pending.set(task.id, turn);
  last = turn;
}

/** The voice turn `taskId` finished: returns its reply language (null when it isn't one of ours). */
export function finishVoiceTurn(taskId: string, now = Date.now()): string | null {
  const turn = pending.get(taskId);
  if (!turn) return null;
  pending.delete(taskId);
  if (last?.taskId === taskId) last = { ...turn, at: now };
  return turn.lang;
}

/** Forget the conversation (tests; a fresh start). */
export function resetConversation(): void {
  last = null;
  hud = { open: 0, chat: null };
  pending.clear();
  heard = null;
}
