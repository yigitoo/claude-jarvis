import type { Workspace } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";
import { readJson, writeJson } from "../../shared/lib/storage";
import type { Thread } from "./threads";

/** How the sidebar's Recents are filtered, grouped and sorted (remembered on this device). */
export interface RecentsView {
  project: "all" | "current";
  since: "all" | "day" | "week" | "month";
  groupBy: "none" | "project" | "date";
  sortBy: "activity" | "created";
}

export const DEFAULT_RECENTS_VIEW: RecentsView = { project: "all", since: "all", groupBy: "none", sortBy: "activity" };
const KEY = "jarvis.sidebar.recentsView";

const OPTIONS: { [K in keyof RecentsView]: readonly RecentsView[K][] } = {
  project: ["all", "current"],
  since: ["all", "day", "week", "month"],
  groupBy: ["none", "project", "date"],
  sortBy: ["activity", "created"],
};

/** A stored view with any unknown value (an older or newer build) back at its default. */
export function readView(raw: unknown): RecentsView {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = <K extends keyof RecentsView>(k: K): RecentsView[K] => ((OPTIONS[k] as readonly unknown[]).includes(v[k]) ? (v[k] as RecentsView[K]) : DEFAULT_RECENTS_VIEW[k]);
  return { project: pick("project"), since: pick("since"), groupBy: pick("groupBy"), sortBy: pick("sortBy") };
}

export const recentsView = createStore<RecentsView>(readView(readJson(KEY, DEFAULT_RECENTS_VIEW)));
export function setRecentsView(patch: Partial<RecentsView>): void {
  const next = { ...recentsView.get(), ...patch };
  writeJson(KEY, next);
  recentsView.set(next);
}

export const isDefaultView = (v: RecentsView) => (Object.keys(DEFAULT_RECENTS_VIEW) as Array<keyof RecentsView>).every((k) => v[k] === DEFAULT_RECENTS_VIEW[k]);

const DAY = 86_400_000;
const SINCE_MS = { day: DAY, week: 7 * DAY, month: 30 * DAY } as const;

export interface RecentsGroup {
  /** null: one ungrouped list. */
  title: string | null;
  threads: Thread[];
  /** Grouped by project: the project's id (its chats can be deleted at once). */
  workspaceId?: string;
}

const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Which date bucket a time falls in, as Claude groups its history. */
export function dateBucket(iso: string, now: number): string {
  const t = Date.parse(iso);
  const today = startOfDay(now);
  if (t >= today) return "Today";
  if (t >= today - DAY) return "Yesterday";
  if (t >= today - 7 * DAY) return "Previous 7 days";
  if (t >= today - 30 * DAY) return "Previous 30 days";
  return "Older";
}

/** The Recents threads after the view's filter, sort and grouping. */
export function applyRecentsView(threads: readonly Thread[], view: RecentsView, opts: { now: number; workspaceId: string | null; workspaces: readonly Pick<Workspace, "id" | "name">[] }): RecentsGroup[] {
  const at = (th: Thread) => (view.sortBy === "created" ? th.root.createdAt : th.latest);
  let list = threads.filter((th) => view.project === "all" || th.root.workspaceId === opts.workspaceId);
  if (view.since !== "all") {
    const from = opts.now - SINCE_MS[view.since];
    list = list.filter((th) => Date.parse(th.latest) >= from);
  }
  list = [...list].sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0));
  if (view.groupBy === "none") return [{ title: null, threads: list }];
  const groups = new Map<string, Thread[]>();
  const nameOf = (id: string) => opts.workspaces.find((w) => w.id === id)?.name ?? "Other";
  const byProject = view.groupBy === "project";
  for (const th of list) {
    const key = byProject ? th.root.workspaceId : dateBucket(at(th), opts.now);
    groups.set(key, [...(groups.get(key) ?? []), th]);
  }
  // Insertion order is newest first for both groupings, which is the order to show them in.
  return [...groups].map(([key, threads]) => (byProject ? { title: nameOf(key), threads, workspaceId: key } : { title: key, threads }));
}
