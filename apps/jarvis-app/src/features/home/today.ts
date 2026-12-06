import { isTerminalTaskStatus, type Task } from "@superskill/protocol";
import { chatHeads } from "../tasks/threads";

/** Who has to act next: you, Jarvis, or nobody (finished today). */
export interface Today {
  /** Waiting on you but its request has not reached this device's cache yet. */
  needsYou: Task[];
  working: Task[];
  /** One row per chat whose newest turn finished today: that turn, under the chat's name. */
  doneToday: Task[];
  /** Pending requests in the approvals cache plus needsYou tasks. */
  needsCount: number;
}

const sameDay = (iso: string, now: number) => new Date(iso).toDateString() === new Date(now).toDateString();

/**
 * Group tasks by who acts next. A task waiting for approval counts as "needs you", never as
 * running, so the headline and the rows can not disagree. Tasks whose request is already a
 * card (approvalTaskIds) are left to the card.
 */
export function groupToday(tasks: Task[], approvalCount: number, approvalTaskIds: ReadonlySet<string>, now: number): Today {
  const needsYou = tasks.filter((t) => t.status === "waiting_approval" && !approvalTaskIds.has(t.id));
  const working = tasks.filter((t) => t.status === "queued" || t.status === "running");
  // A chat of three turns is one thing done, as in the sidebar, not three rows.
  const doneToday = chatHeads(tasks).filter((t) => isTerminalTaskStatus(t.status) && sameDay(t.updatedAt, now));
  return { needsYou, working, doneToday, needsCount: approvalCount + needsYou.length };
}

/** "2 need you · 1 running · 3 done today", or a plain all-clear. Only states that exist. */
export function stateLine(t: Today): string {
  const parts: string[] = [];
  if (t.needsCount) parts.push(`${t.needsCount} need${t.needsCount === 1 ? "s" : ""} you`);
  if (t.working.length) parts.push(`${t.working.length} running`);
  if (t.doneToday.length) parts.push(`${t.doneToday.length} done today`);
  return parts.length ? parts.join(" · ") : "Nothing running. Ask for something below, or hold the mic and talk.";
}

/** "Friday, Dec 4": the date is the headline, the state line says what is going on. */
export function dateHeadline(now: number, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "long", month: "short", day: "numeric" }).format(now);
}
