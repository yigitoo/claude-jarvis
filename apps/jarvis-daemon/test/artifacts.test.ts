import { describe, expect, it } from "vitest";
import { join } from "node:path";
import type { JarvisEvent } from "@superskill/protocol";
import { ArtifactService } from "../src/artifacts/artifact-service.js";
import { ArtifactError, ArtifactStore } from "../src/artifacts/artifact-store.js";
import { EventBus } from "../src/events/bus.js";
import { FakeClock, tmpDir } from "./helpers.js";

function setup() {
  const t = tmpDir();
  const bus = new EventBus();
  const events: JarvisEvent[] = [];
  bus.subscribe((e) => events.push(e));
  const svc = new ArtifactService(new ArtifactStore(join(t.dir, "artifacts"), new FakeClock()), bus);
  return { svc, events, ...t };
}

describe("artifacts", () => {
  it("versions in place and emits artifact.updated", () => {
    const { svc, events, cleanup } = setup();
    const a = svc.show({ title: "Report", kind: "markdown", content: "# v1", taskId: "t_1", workspaceId: "w" });
    const b = svc.show({ id: a.id, title: "Report", kind: "markdown", content: "# v2", taskId: null, workspaceId: null });
    expect(b.version).toBe(2);
    expect(b.taskId).toBe("t_1");
    expect(svc.get(a.id)?.content).toBe("# v2");
    expect(events.filter((e) => e.type === "artifact.updated")).toHaveLength(2);
    cleanup();
  });

  it("validates per-kind content", () => {
    const { svc, cleanup } = setup();
    const base = { title: "T", taskId: null, workspaceId: null };
    expect(svc.show({ ...base, kind: "table", content: { columns: ["a"], rows: [[1], ["x"], [null]] } }).kind).toBe("table");
    expect(svc.show({ ...base, kind: "table", content: JSON.stringify({ columns: ["a"], rows: [] }) }).kind).toBe("table");
    expect(() => svc.show({ ...base, kind: "table", content: { rows: [] } })).toThrow(ArtifactError);
    expect(() => svc.show({ ...base, kind: "chart", content: { data: { url: "https://evil/data.json" }, mark: "bar" } })).toThrow(/inline/);
    expect(svc.show({ ...base, kind: "chart", content: { data: { values: [{ a: 1 }] }, mark: "bar" } }).kind).toBe("chart");
    expect(() => svc.show({ ...base, kind: "markdown", content: { x: 1 } })).toThrow(ArtifactError);
    expect(() => svc.show({ ...base, id: "art_missing", kind: "markdown", content: "x" })).toThrow(/No such/);
    cleanup();
  });

  it("serves html only via html(), pins, filters and deletes", () => {
    const { svc, events, cleanup } = setup();
    const h = svc.show({ title: "Page", kind: "html", content: "<h1>hi</h1>", taskId: "t_9", workspaceId: null });
    expect(svc.get(h.id)?.content).toBeNull();
    expect(svc.html(h.id)).toBe("<h1>hi</h1>");
    expect(svc.setPinned(h.id, true)?.pinned).toBe(true);
    expect(svc.list({ pinned: true }).map((a) => a.id)).toEqual([h.id]);
    expect(svc.list({ taskId: "t_other" })).toEqual([]);
    expect(svc.delete(h.id)).toBe(true);
    expect(svc.delete(h.id)).toBe(false);
    expect(events.at(-1)).toMatchObject({ type: "artifact.deleted", artifactId: h.id });
    cleanup();
  });
});
