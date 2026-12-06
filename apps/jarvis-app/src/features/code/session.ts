import { viewerKind } from "../viewers/kind";
import type { EditorState } from "@codemirror/state";
import { api } from "../../shared/api";
import { ApiError } from "../../shared/api/errors";
import { createStore } from "../../shared/lib/createStore";
import { readJson, writeJson } from "../../shared/lib/storage";

/** One open file in the code screen. The text itself lives in its EditorState (see `docs`). */
export interface FileTab {
  path: string;
  status: "loading" | "ready" | "error";
  error?: string;
  /** Edited since it was opened or last saved. */
  dirty: boolean;
  /** Why it can't be saved from the app (control files). */
  readOnly?: string;
  saving?: boolean;
  /** The save was refused because the file changed on disk since it was opened. */
  conflict?: boolean;
}

export interface WorkspaceTabs {
  tabs: FileTab[];
  active: string | null;
}

/** What the last save or load saw on disk, per open file. */
export interface DocMeta {
  hash: string;
  saved: string;
  /** Built by the editor when the file is first shown; kept while its tab is open. */
  state: EditorState | null;
}

const EMPTY: WorkspaceTabs = { tabs: [], active: null };
const tabsKey = (ws: string) => `jarvis.code.tabs.${ws}`;
const docKey = (ws: string, path: string) => `${ws}\u0000${path}`;

export const tabsStore = createStore<Record<string, WorkspaceTabs>>({});
export const docs = new Map<string, DocMeta>();
export const docOf = (ws: string, path: string) => docs.get(docKey(ws, path));

export const getTabs = (ws: string): WorkspaceTabs => tabsStore.get()[ws] ?? EMPTY;

function setTabs(ws: string, fn: (s: WorkspaceTabs) => WorkspaceTabs): void {
  tabsStore.set((all) => {
    const next = fn(all[ws] ?? EMPTY);
    writeJson(tabsKey(ws), { paths: next.tabs.map((t) => t.path), active: next.active });
    return { ...all, [ws]: next };
  });
}

const patchTab = (ws: string, path: string, patch: Partial<FileTab>) =>
  setTabs(ws, (s) => ({ ...s, tabs: s.tabs.map((t) => (t.path === path ? { ...t, ...patch } : t)) }));

function message(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return e instanceof Error ? e.message : String(e);
}

async function load(ws: string, path: string): Promise<void> {
  // PDFs, spreadsheets, documents and pictures open in a viewer that reads the bytes itself.
  if (viewerKind(path)) {
    patchTab(ws, path, { status: "ready", error: undefined, dirty: false, conflict: false, readOnly: "Shown in the viewer." });
    return;
  }
  try {
    const f = await api.readWorkspaceFile(ws, path);
    docs.set(docKey(ws, path), { hash: f.hash, saved: f.content, state: null });
    patchTab(ws, path, { status: "ready", error: undefined, dirty: false, conflict: false, readOnly: f.readOnly });
  } catch (e) {
    patchTab(ws, path, { status: "error", error: message(e) });
  }
}

// ---------- recently opened ----------
const RECENT_MAX = 8;
const recentKey = (ws: string) => `jarvis.code.recent.${ws}`;
/** Files opened lately, newest first, per workspace (kept across launches). */
export const recentStore = createStore<Record<string, readonly string[]>>({});
export function recentFiles(ws: string): readonly string[] {
  const known = recentStore.get()[ws];
  if (known) return known;
  const saved = readJson<unknown>(recentKey(ws), []);
  const list = Array.isArray(saved) ? saved.filter((p): p is string => typeof p === "string").slice(0, RECENT_MAX) : [];
  recentStore.set((all) => ({ ...all, [ws]: list }));
  return list;
}
function noteRecent(ws: string, path: string): void {
  const next = [path, ...recentFiles(ws).filter((p) => p !== path)].slice(0, RECENT_MAX);
  recentStore.set((all) => ({ ...all, [ws]: next }));
  writeJson(recentKey(ws), next);
}

/** Opens (or focuses) a file's tab and loads it. */
export function openFile(ws: string, path: string): void {
  noteRecent(ws, path);
  const existing = getTabs(ws).tabs.find((t) => t.path === path);
  setTabs(ws, (s) => ({ tabs: existing ? s.tabs : [...s.tabs, { path, status: "loading", dirty: false }], active: path }));
  if (!existing || existing.status === "error") void load(ws, path);
}

/** Restores the tabs left open last time (their contents are read again). */
export function restoreTabs(ws: string): void {
  if (tabsStore.get()[ws]) return;
  const saved = readJson<{ paths?: string[]; active?: string | null }>(tabsKey(ws), {});
  const paths = (saved.paths ?? []).filter((p) => typeof p === "string").slice(0, 20);
  setTabs(ws, () => ({ tabs: paths.map((path) => ({ path, status: "loading", dirty: false })), active: saved.active && paths.includes(saved.active) ? saved.active : (paths[0] ?? null) }));
  for (const p of paths) void load(ws, p);
}

export function activate(ws: string, path: string | null): void {
  setTabs(ws, (s) => ({ ...s, active: path }));
}

export function closeTab(ws: string, path: string): void {
  docs.delete(docKey(ws, path));
  setTabs(ws, (s) => {
    const i = s.tabs.findIndex((t) => t.path === path);
    const tabs = s.tabs.filter((t) => t.path !== path);
    const active = s.active === path ? (tabs[Math.min(i, tabs.length - 1)]?.path ?? null) : s.active;
    return { tabs, active };
  });
}

export function setDirty(ws: string, path: string, dirty: boolean): void {
  const t = getTabs(ws).tabs.find((x) => x.path === path);
  if (t && t.dirty !== dirty) patchTab(ws, path, { dirty });
}

/** The text a tab holds right now. */
export const currentText = (ws: string, path: string): string | null => {
  const d = docOf(ws, path);
  return d ? (d.state?.doc.toString() ?? d.saved) : null;
};

/**
 * Saves a tab. `force` saves over a change made on disk (after a conflict): it reads the file's
 * current hash first, so the daemon still refuses if it changes again in between.
 */
export async function saveFile(ws: string, path: string, force = false): Promise<boolean> {
  const tab = getTabs(ws).tabs.find((t) => t.path === path);
  const d = docOf(ws, path);
  if (!tab || !d || tab.readOnly || tab.saving) return false;
  const content = currentText(ws, path) ?? "";
  patchTab(ws, path, { saving: true });
  try {
    const base = force ? (await api.readWorkspaceFile(ws, path)).hash : d.hash;
    const f = await api.writeWorkspaceFile(ws, { path, content, baseHash: base });
    d.hash = f.hash;
    d.saved = content;
    const still = currentText(ws, path) === content;
    patchTab(ws, path, { saving: false, conflict: false, dirty: !still });
    return true;
  } catch (e) {
    const conflict = e instanceof ApiError && e.status === 409;
    patchTab(ws, path, { saving: false, conflict });
    throw e;
  }
}

/** Drops local edits and reads the file again from disk. */
export function reloadFile(ws: string, path: string): Promise<void> {
  docs.delete(docKey(ws, path));
  patchTab(ws, path, { status: "loading", dirty: false, conflict: false });
  return load(ws, path);
}

export const anyDirty = (): boolean => Object.values(tabsStore.get()).some((s) => s.tabs.some((t) => t.dirty));

// ---------- editor preferences ----------
export interface CodePrefs {
  vim: boolean;
  wrap: boolean;
}
const PREFS_KEY = "jarvis.code.prefs";
export const prefsStore = createStore<CodePrefs>({ vim: false, wrap: false, ...readJson<Partial<CodePrefs>>(PREFS_KEY, {}) });
export function setPrefs(patch: Partial<CodePrefs>): void {
  prefsStore.set((p) => {
    const next = { ...p, ...patch };
    writeJson(PREFS_KEY, next);
    return next;
  });
}

// ---------- jumps (go to definition) ----------
export interface Jump {
  ws: string;
  path: string;
  /** 1-based line, 0-based column. */
  line: number;
  col: number;
  /** Bumped per request, so jumping twice to the same place still runs. */
  seq: number;
}
let jumpSeq = 0;
/** Where the editor should put the cursor once the file is shown; cleared by the editor. */
export const jumpStore = createStore<Jump | null>(null);
/** Opens a file (or focuses its tab) and moves the cursor to a line and column. */
export function openAt(ws: string, path: string, line: number, col = 0): void {
  openFile(ws, path);
  jumpStore.set(() => ({ ws, path, line, col, seq: ++jumpSeq }));
}
export const clearJump = (): void => jumpStore.set(() => null);
