import { readJson, writeJson } from "../../shared/lib/storage";

const SYNC_KEY = "jarvis.settings.sync";

/** What this device knows about the hub's copy: the version it holds, and whether it has unsent edits. */
export interface SyncState {
  /** The hub's updatedAt this device last applied or sent; null: never synced. */
  at: string | null;
  dirty: boolean;
}

export const readSyncState = (): SyncState => readJson<SyncState>(SYNC_KEY, { at: null, dirty: false });
export const writeSyncState = (s: SyncState): void => writeJson(SYNC_KEY, s);

/**
 * What to do with the hub's copy of the settings:
 * - "apply" it here: it changed on another device and this one has no unsent edits, or this device
 *   never synced (a new device or address takes your settings instead of overwriting them);
 * - "push" ours: we have unsent edits, or the hub has none yet and this device has real settings;
 * - "none": already the same.
 */
export function decideSync(input: { serverAt: string | null; state: SyncState; hasLocal: boolean }): "apply" | "push" | "none" {
  const { serverAt, state, hasLocal } = input;
  if (serverAt === null) return state.dirty || hasLocal || state.at !== null ? "push" : "none";
  if (state.at === null) return "apply";
  if (state.dirty) return "push";
  return serverAt !== state.at ? "apply" : "none";
}
