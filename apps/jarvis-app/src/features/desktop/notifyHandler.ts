import type { TaskStatus } from "@superskill/protocol";
import { bridgeCall } from "../../shared/lib/desktopShell";
import { isFresh } from "../../shared/lib/freshness";
import { markdownToSpeech } from "../../shared/lib/markdown";
import type { EventHandler } from "../live/types";
import { riskLabel } from "../approvals/labels";
import { isActive, statusLabel } from "../tasks/labels";

const BODY_MAX_CHARS = 140;
/** Task ids already announced in a finished state (replays and repeated updates stay quiet). */
const announced = new Set<string>();

const clip = (text: string) => (text.length > BODY_MAX_CHARS ? `${text.slice(0, BODY_MAX_CHARS - 1)}…` : text);

function finishedTitle(status: TaskStatus, title: string): string {
  return `${statusLabel[status]}: ${title}`;
}

/**
 * Native notifications in the desktop app (it skips them while a Jarvis window has focus).
 * Only fresh events count, so a reconnect replay doesn't re-announce old work.
 */
export const desktopNotifyHandler: EventHandler = (e) => {
  if (!isFresh(e.at)) return;
  if (e.type === "approval.requested" && e.approval.status === "pending") {
    const { approval } = e;
    bridgeCall((b) => b.notify({ title: `Approval needed · ${riskLabel[approval.risk]}`, body: clip(approval.summary) }));
    return;
  }
  if (e.type !== "task.updated" || isActive(e.task.status) || announced.has(e.task.id)) return;
  announced.add(e.task.id);
  const { task } = e;
  const body = task.result ? clip(markdownToSpeech(task.result)) : (task.error ?? undefined);
  bridgeCall((b) => b.notify({ title: finishedTitle(task.status, task.title), body }));
};
