/**
 * Device credential storage.
 * localStorage is used on purpose: an installed PWA on iOS gets its own storage container,
 * survives restarts, and the token is scoped to this origin (your tailnet hostname).
 * Trade-off: any script running on this origin could read it, so the app ships no third-party
 * scripts, renders markdown only after DOMPurify, and the token can be revoked from Settings
 * or on the computer at any time. See README "Security notes".
 */
const KEY = "jarvis.device";

export interface DeviceCredential {
  token: string;
  deviceId: string;
  computerName: string;
  pairedAt: string;
}

type Listener = () => void;
const listeners = new Set<Listener>();
let cached: DeviceCredential | null | undefined;

function read(): DeviceCredential | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<DeviceCredential>;
    if (typeof v.token === "string" && typeof v.deviceId === "string") {
      return {
        token: v.token,
        deviceId: v.deviceId,
        computerName: v.computerName ?? "",
        pairedAt: v.pairedAt ?? "",
      };
    }
  } catch {
    /* corrupted or storage disabled */
  }
  return null;
}

export const credentials = {
  get(): DeviceCredential | null {
    if (cached === undefined) cached = read();
    return cached;
  },
  set(cred: DeviceCredential): void {
    cached = cred;
    try {
      localStorage.setItem(KEY, JSON.stringify(cred));
    } catch {
      /* private mode: keep in memory for this session */
    }
    listeners.forEach((l) => l());
  },
  clear(): void {
    cached = null;
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    listeners.forEach((l) => l());
  },
  subscribe(l: Listener): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
