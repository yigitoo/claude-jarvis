import type { Task } from "@superskill/protocol";

/**
 * "görevi durdur", "iptal et", "stop the task": the whole sentence only, so "testi durdurma
 * mantığını düzelt" stays a request, and a bare "dur" stays the word that stops Jarvis talking.
 */
const CANCEL_RE = /^(?:görevi|işi|çalışan görevi|son görevi)? ?(?:durdur|iptal et)$|^(?:stop|cancel) (?:the|this|that) (?:task|job|run)$|^cancel it$/;

export function isCancelCommand(text: string): boolean {
  const raw = text.trim().replace(/^(?:hey |ok )?jarvis[, ]+/i, "").replace(/[.!?]+$/, "").trim();
  const t = /[çğıöşüİ]/i.test(raw) ? raw.toLocaleLowerCase("tr") : raw.toLowerCase();
  return t !== "durdur" && CANCEL_RE.test(t);
}

/** The task a spoken "stop" means: the newest one still queued, running or waiting for you. */
export function taskToCancel(tasks: readonly Task[]): Task | null {
  // The one actually working (or waiting on you) before one still in the queue.
  const rank = (t: Task) => (t.status === "running" || t.status === "waiting_approval" ? 2 : t.status === "queued" ? 1 : 0);
  return tasks.reduce<Task | null>((a, t) => (rank(t) === 0 ? a : !a || rank(t) > rank(a) || (rank(t) === rank(a) && t.createdAt > a.createdAt) ? t : a), null);
}

const clip = (title: string) => (title.length > 80 ? `${title.slice(0, 79)}…` : title).replace(/[.!?]+$/, "");

/** What Jarvis says. `outcome`: stopped, couldn't (an error), done (it had finished already), offline (no answer from the computer). */
export function cancelSaid(task: Task | null, tr: boolean, outcome: boolean | "done" | "offline" = false): string {
  if (outcome === "offline") return tr ? "Bilgisayara şu an ulaşamıyorum." : "I can't reach the computer right now.";
  if (!task) return tr ? "Şu an çalışan bir görev yok." : "Nothing is running right now.";
  if (outcome === "done") return tr ? `Zaten bitmişti: ${clip(task.title)}.` : `It had already finished: ${clip(task.title)}.`;
  if (outcome) return tr ? `Durduramadım: ${clip(task.title)}.` : `I couldn't stop it: ${clip(task.title)}.`;
  return tr ? `Durdurdum: ${clip(task.title)}.` : `Stopped: ${clip(task.title)}.`;
}
