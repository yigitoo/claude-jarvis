import type { Task } from "@superskill/protocol";

export interface Thread {
  root: Task;
  /** Follow-ups of the root (and of each other), oldest first. */
  children: Task[];
  /** The most recent activity in the thread (ISO). */
  latest: string;
}

/**
 * Groups a history into conversations: a follow-up (continueTaskId) sits under the task it
 * continues, however long the chain. A follow-up whose parent is not in the list starts its
 * own thread. Threads are ordered by their latest activity.
 */
export function groupThreads(tasks: readonly Task[]): Thread[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const rootOf = (t: Task): Task => {
    let cur = t;
    const seen = new Set<string>();
    while (cur.continueTaskId && byId.has(cur.continueTaskId) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.continueTaskId)!;
    }
    return cur;
  };
  const threads = new Map<string, Thread>();
  for (const t of tasks) {
    const root = rootOf(t);
    const th = threads.get(root.id) ?? { root, children: [], latest: root.updatedAt };
    if (t.id !== root.id) th.children.push(t);
    if (t.updatedAt > th.latest) th.latest = t.updatedAt;
    threads.set(root.id, th);
  }
  for (const th of threads.values()) th.children.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return [...threads.values()].sort((a, b) => b.latest.localeCompare(a.latest));
}

/** A thread's newest turn by start time. */
export const newestTurn = (th: Thread): Task => [th.root, ...th.children].reduce((a, t) => (t.createdAt > a.createdAt ? t : a));

/**
 * One entry per chat, newest activity first: its newest turn (status, link target) under the
 * chat's name, which lives on the first turn. For lists that show chats, as the sidebar does.
 */
export function chatHeads(tasks: readonly Task[]): Task[] {
  return groupThreads(tasks).map((th) => ({ ...newestTurn(th), title: th.root.title, pinned: th.root.pinned, archivedAt: th.root.archivedAt }));
}
