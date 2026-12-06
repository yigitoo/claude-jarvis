import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserPrefs } from "@superskill/protocol";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { applySyncedSettings, getSettings, hadSavedSettings, onSyncedEdit, syncedSettings } from "./store";
import { decideSync, readSyncState, writeSyncState } from "./sync";

const PUSH_DELAY_MS = 700;

/**
 * Keeps theme, chat text and the other synced settings the same on every device of yours: the
 * hub holds a copy; an edit here is sent shortly after, and an edit elsewhere arrives with the
 * `changed` event that refetches it. Offline, edits wait and go out on the next fetch.
 */
export function SettingsSync() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: queryKeys.prefs, queryFn: () => api.prefs(), staleTime: 60_000, refetchOnWindowFocus: true });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = useRef(async () => {
    try {
      const saved = await api.putPrefs(syncedSettings(getSettings()));
      writeSyncState({ at: saved.updatedAt, dirty: false });
      qc.setQueryData<UserPrefs>(queryKeys.prefs, saved);
    } catch {
      // Stays dirty: sent with the next fetch (reconnect, focus, another device's change).
    }
  });

  useEffect(
    () =>
      onSyncedEdit(() => {
        writeSyncState({ ...readSyncState(), dirty: true });
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void push.current(), PUSH_DELAY_MS);
      }),
    [],
  );
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  useEffect(() => {
    if (!data) return;
    const state = readSyncState();
    switch (decideSync({ serverAt: data.updatedAt, state, hasLocal: hadSavedSettings })) {
      case "apply":
        applySyncedSettings(data.prefs);
        writeSyncState({ at: data.updatedAt, dirty: false });
        break;
      case "push":
        void push.current();
        break;
      case "none":
        break;
    }
  }, [data]);

  return null;
}
