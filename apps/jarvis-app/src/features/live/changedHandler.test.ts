import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { changedEventHandler, keysFor } from "./changedHandler";

const ev = (resource: string, id: string | null = null) => ({ type: "changed", resource, id, seq: 1, at: "2026-12-06T10:00:00.000Z" }) as never;

describe("changed events", () => {
  it("names the queries each resource makes stale", () => {
    expect(keysFor(ev("todos", "w1"))).toEqual([["issues", "w1", "todos"]]);
    expect(keysFor(ev("workspaces", "w1"))).toEqual([["workspaces"]]);
    expect(keysFor(ev("email"))).toEqual([["email"]]);
  });

  it("refetches the matching cached queries and leaves the rest", () => {
    const qc = new QueryClient();
    qc.setQueryData(["workspaces"], []);
    qc.setQueryData(["schedules"], []);
    changedEventHandler(ev("workspaces", "w1"), { qc, deviceId: null });
    expect(qc.getQueryState(["workspaces"])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(["schedules"])?.isInvalidated).toBe(false);
  });

  it("refetches the Library, not the artifacts, when the Library changed", () => {
    expect(keysFor(ev("artifacts", "library"))).toEqual([["library", "list"]]);
    expect(keysFor(ev("artifacts", "a_1"))).toEqual([["artifacts"]]);
    expect(keysFor(ev("artifacts"))).toEqual([["artifacts"], ["library", "list"]]);
  });
});
