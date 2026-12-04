import { beforeEach, describe, expect, it } from "vitest";
import { credentials, type DeviceCredential } from "./credentials";

const KEY = "jarvis.device";
const cred = (token: string, deviceId = "d_1"): DeviceCredential => ({ token, deviceId, computerName: "vm", pairedAt: "2026-12-04T20:59:00Z" });
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as DeviceCredential | null;

/** What the browser does in this window when another window of the origin writes the key. */
function otherWindowWrites(value: DeviceCredential | null) {
  const newValue = value ? JSON.stringify(value) : null;
  if (newValue) localStorage.setItem(KEY, newValue);
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new StorageEvent("storage", { key: KEY, newValue, storageArea: localStorage }));
}

// Found in a real run of the desktop app (docs/jarvis/e2e-real-run-2026-12-04.md): the voice pill
// window loads before the computer is paired, its speech-status request (no token) got a 401, and
// the 401 handler removed the credential the main window had just stored. After a restart the
// desktop app was unpaired, and the talk key never worked.
describe("device credentials across windows", () => {
  beforeEach(() => credentials.clear());

  it("a 401 for a request that carried no token does not erase a credential stored by another window", () => {
    otherWindowWrites(cred("tok-new"));
    credentials.rejected(null);
    expect(stored()?.token).toBe("tok-new");
    expect(credentials.get()?.token).toBe("tok-new");
  });

  it("a 401 for an older token keeps the newer credential another window paired with", () => {
    credentials.set(cred("tok-old"));
    otherWindowWrites(cred("tok-new", "d_2"));
    credentials.rejected("tok-old");
    expect(stored()?.token).toBe("tok-new");
    expect(credentials.get()?.deviceId).toBe("d_2");
  });

  it("a 401 for the current token still signs this device out", () => {
    credentials.set(cred("tok-1"));
    credentials.rejected("tok-1");
    expect(stored()).toBeNull();
    expect(credentials.get()).toBeNull();
  });

  it("a window that loaded unpaired picks up the credential when another window pairs, and drops it when it unpairs", () => {
    expect(credentials.get()).toBeNull();
    otherWindowWrites(cred("tok-2"));
    expect(credentials.get()?.token).toBe("tok-2");
    otherWindowWrites(null);
    expect(credentials.get()).toBeNull();
  });
});
