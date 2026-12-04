/**
 * Device credential storage.
 * localStorage on purpose: an installed PWA keeps it across restarts and it is scoped to this
 * origin (your tailnet hostname). Trade-off: any script on this origin could read it, so the app
 * ships no third-party scripts, sanitizes all rendered markdown, isolates HTML reports in a
 * sandboxed iframe without same-origin, and the token can be revoked any time (README "Security").
 */
import type { PairResponse } from "@superskill/protocol";
import { createStore } from "../lib/createStore";
import { readJson, removeKey, writeJson } from "../lib/storage";

const STORAGE_KEY = "jarvis.device";

export interface DeviceCredential extends Pick<PairResponse, "token" | "deviceId" | "computerName"> {
  pairedAt: string;
}

function load(): DeviceCredential | null {
  const v = readJson<Partial<DeviceCredential> | null>(STORAGE_KEY, null);
  if (!v || typeof v.token !== "string" || typeof v.deviceId !== "string") return null;
  return { token: v.token, deviceId: v.deviceId, computerName: v.computerName ?? "", pairedAt: v.pairedAt ?? "" };
}

const store = createStore<DeviceCredential | null>(load());

export const credentials = {
  get: store.get,
  subscribe: store.subscribe,
  use: store.use,
  set(cred: DeviceCredential): void {
    writeJson(STORAGE_KEY, cred);
    store.set(cred);
  },
  clear(): void {
    removeKey(STORAGE_KEY);
    store.set(null);
  },
};
