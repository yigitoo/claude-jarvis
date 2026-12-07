import { dehydrate, hydrate, type DehydratedState, type Query, type QueryClient } from "@tanstack/react-query";

/**
 * Offline reading: what the app last fetched is kept in localStorage and shown when the hub can't
 * be reached (no CRDT, nothing is edited offline). One copy per paired device, cleared on unpair.
 * Built on TanStack Query's own dehydrate/hydrate, so no extra package.
 */
const PREFIX = "jarvis.cache.";
const VERSION = 1;
const MAX_AGE_MS = 7 * 24 * 3600_000;
const SAVE_EVERY_MS = 2_000;
/** Past this the chat transcripts are dropped from the copy first, then nothing is kept. */
const MAX_CHARS = 3_000_000;

/** Lists and pages worth reading offline. Raw file bytes, search results and live stats are not. */
const KEPT = new Set(["workspaces", "tasks", "archived-tasks", "task", "approvals", "brain", "schedules", "issues", "artifacts", "email", "devices", "health", "hub", "me", "library"]);

const keep = (q: Query, withTranscripts: boolean): boolean => {
  const head = q.queryKey[0];
  if (typeof head !== "string" || !KEPT.has(head) || q.state.status !== "success") return false;
  if (head === "task" && !withTranscripts) return false;
  if (head === "brain" && q.queryKey[1] === "search") return false;
  // The Library's list, not its file bytes or thumbnails.
  if (head === "library" && q.queryKey[1] !== "list") return false;
  return true;
};

interface Saved {
  v: number;
  at: number;
  state: DehydratedState;
}

const keyFor = (deviceId: string) => PREFIX + deviceId;

/** Puts the saved copy (if fresh enough) into the cache before the first render. */
export function restoreCache(qc: QueryClient, deviceId: string, now = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(keyFor(deviceId));
    if (!raw) return false;
    const saved = JSON.parse(raw) as Saved;
    if (saved.v !== VERSION || now - saved.at > MAX_AGE_MS) return false;
    hydrate(qc, saved.state);
    return true;
  } catch {
    return false;
  }
}

/** Writes the copy a moment after the cache changes. Returns the stop function. */
export function persistCache(qc: QueryClient, deviceId: string): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    timer = null;
    for (const withTranscripts of [true, false]) {
      const json = JSON.stringify({ v: VERSION, at: Date.now(), state: dehydrate(qc, { shouldDehydrateQuery: (q) => keep(q, withTranscripts) }) } satisfies Saved);
      if (json.length > MAX_CHARS) continue;
      try {
        localStorage.setItem(keyFor(deviceId), json);
        return;
      } catch {
        // Quota: try the smaller copy, else keep nothing rather than a stale one.
      }
    }
    try {
      localStorage.removeItem(keyFor(deviceId));
    } catch {
      // Storage unavailable.
    }
  };
  const unsubscribe = qc.getQueryCache().subscribe((e) => {
    if (e.type !== "updated" || timer) return;
    timer = setTimeout(save, SAVE_EVERY_MS);
  });
  return () => {
    unsubscribe();
    if (timer) clearTimeout(timer);
  };
}

/** Unpairing (or pairing as someone else) leaves no one's data behind on this device. */
export function clearSavedCaches(): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) localStorage.removeItem(k);
    }
  } catch {
    // Storage unavailable.
  }
}
