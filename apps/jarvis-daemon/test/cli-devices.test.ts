import { describe, expect, it } from "vitest";
import { localStamp, olderPairingIds } from "../src/cli/commands/devices.js";

describe("jarvis devices", () => {
  it("prints local time without seconds", () => {
    expect(localStamp("2026-12-06T01:09:30Z")).toMatch(/^2026-12-0[56] \d\d:\d\d$/);
  });

  it("marks active pairings of a name seen less recently than another, never revoked ones", () => {
    const d = (id: string, name: string, seen: string, revokedAt: string | null = null) => ({ id, name, createdAt: seen, lastSeenAt: seen, revokedAt });
    const ids = olderPairingIds([d("a", "Chrome", "2026-12-06T01:00:00Z"), d("b", "Chrome", "2026-12-06T02:00:00Z"), d("c", "Chrome", "2026-12-06T00:00:00Z", "x"), d("p", "Phone", "2026-12-06T01:00:00Z")]);
    expect([...ids]).toEqual(["a"]);
  });
});
