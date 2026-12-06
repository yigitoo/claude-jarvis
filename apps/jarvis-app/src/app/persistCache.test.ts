import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSavedCaches, persistCache, restoreCache } from "./persistCache";

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("offline cache", () => {
  it("saves the lists a device read and puts them back on the next start", () => {
    vi.useFakeTimers();
    const qc = new QueryClient();
    const stop = persistCache(qc, "dev_1");
    qc.setQueryData(["workspaces"], [{ id: "w1" }]);
    qc.setQueryData(["files", "w1", "raw", "a.png"], "bytes");
    vi.advanceTimersByTime(2_500);
    stop();
    const next = new QueryClient();
    expect(restoreCache(next, "dev_1")).toBe(true);
    expect(next.getQueryData(["workspaces"])).toEqual([{ id: "w1" }]);
    // File bytes are not kept.
    expect(next.getQueryData(["files", "w1", "raw", "a.png"])).toBeUndefined();
    // Another device id (another user paired here) reads nothing.
    expect(restoreCache(new QueryClient(), "dev_2")).toBe(false);
  });

  it("drops an old copy and every copy on unpair", () => {
    localStorage.setItem("jarvis.cache.dev_1", JSON.stringify({ v: 1, at: 0, state: { queries: [], mutations: [] } }));
    expect(restoreCache(new QueryClient(), "dev_1", 8 * 24 * 3600_000)).toBe(false);
    clearSavedCaches();
    expect(localStorage.getItem("jarvis.cache.dev_1")).toBeNull();
  });
});
