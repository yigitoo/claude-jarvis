import { describe, expect, it } from "vitest";
import type { Device } from "@superskill/protocol";
import { olderPairings } from "./DevicesSection";

const d = (id: string, name: string, seen: string, current = false): Device => ({ id, name, createdAt: "2026-12-06T01:00:00Z", lastSeenAt: seen, current });

describe("olderPairings", () => {
  it("marks every pairing of a name but the newest, and never this device", () => {
    const list = [
      d("a", "Chrome on Mac", "2026-12-06T04:00:00Z"),
      d("b", "Chrome on Mac", "2026-12-06T05:00:00Z"),
      d("c", "Phone", "2026-12-06T09:00:00Z"),
      d("me", "Browser on Mac", "2026-12-06T01:00:00Z", true),
      d("old", "Browser on Mac", "2026-12-06T08:00:00Z"),
    ];
    expect([...olderPairings(list)].sort()).toEqual(["a", "old"]);
  });
});
