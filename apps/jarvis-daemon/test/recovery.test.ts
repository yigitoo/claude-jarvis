import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Task, TaskStatus } from "@superskill/protocol";
import { pathsFor } from "../src/config/paths.js";
import { ConfigStore } from "../src/config/config.js";
import { createContainer, type Container } from "../src/daemon/container.js";
import type { TaskRecord } from "../src/tasks/task-store.js";
import { writeJson } from "../src/util/fs.js";
import { FakeAdapter, makeWorkspace, tmpDir } from "./helpers.js";

const quick = new FakeAdapter(async function* () {
  yield { kind: "result", ok: true, text: "done" };
});

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

function record(id: string, workspaceId: string, status: TaskStatus, attachmentCount = 0): TaskRecord {
  const at = `2026-01-01T00:00:0${id.slice(-1)}.000Z`;
  const task: Task = {
    id,
    workspaceId,
    prompt: `prompt ${id}`,
    mode: "build",
    status,
    title: id,
    createdAt: at,
    updatedAt: at,
    createdBy: "dev_test",
    continueTaskId: null,
    result: null,
    error: null,
    usage: null,
    agent: "claude-code",
  };
  return { task, sessionId: null, events: [], filesTouched: [], attachmentCount };
}

describe("restart recovery (daemon crashed, not stopped gracefully)", () => {
  it("fails interrupted tasks with a clear error, fails queued image tasks, and re-runs plain queued tasks", async () => {
    const t = tmpDir();
    const home = join(t.dir, "home");
    const config = new ConfigStore(home);
    config.init();
    const ws = config.addWorkspace(makeWorkspace(t.dir, "proj"), "Proj");
    const dir = pathsFor(home).tasksDir;
    writeJson(join(dir, "t_1.json"), record("t_1", ws.id, "running"));
    writeJson(join(dir, "t_2.json"), record("t_2", ws.id, "waiting_approval"));
    writeJson(join(dir, "t_3.json"), record("t_3", ws.id, "queued", 1));
    writeJson(join(dir, "t_4.json"), record("t_4", ws.id, "queued"));
    writeJson(join(dir, "t_5.json"), record("t_5", ws.id, "succeeded"));

    const c: Container = createContainer({ home, adapters: [quick], adminSecret: null });
    cleanups.push(async () => {
      await c.shutdown();
      t.cleanup();
    });
    const status = (id: string) => c.tasks.get(id).task;

    expect(status("t_1")).toMatchObject({ status: "failed", error: expect.stringMatching(/restarted while this task was running/) });
    expect(status("t_2")).toMatchObject({ status: "failed", error: expect.stringMatching(/restarted/) });
    expect(status("t_3")).toMatchObject({ status: "failed", error: expect.stringMatching(/attached images were not kept/) });
    expect(status("t_5").status).toBe("succeeded");
    await expect.poll(() => status("t_4").status).toBe("succeeded");
  });
});
