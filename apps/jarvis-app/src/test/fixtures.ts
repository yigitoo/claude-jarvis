import type { Approval, JarvisEvent, Task } from "@superskill/protocol";

export const T0 = Date.parse("2026-12-01T10:00:00Z");
export const at = (offsetMs = 0) => new Date(T0 + offsetMs).toISOString();

export function task(overrides: Partial<Task> = {}): Task {
  return {
    id: "t_1",
    workspaceId: "ws_1",
    prompt: "Do the thing",
    mode: "build",
    status: "running",
    title: "Do the thing",
    createdAt: at(),
    updatedAt: at(),
    createdBy: "dev_1",
    continueTaskId: null,
    result: null,
    error: null,
    usage: null,
    agent: "claude-code",
    ...overrides,
  };
}

export function approval(overrides: Partial<Approval> = {}): Approval {
  return {
    id: "ap_1",
    taskId: "t_1",
    tool: "Bash",
    summary: "Run: npm install zod",
    input: { command: "npm install zod" },
    risk: "medium",
    createdAt: at(),
    expiresAt: at(600_000),
    status: "pending",
    ...overrides,
  };
}

let seq = 0;
export const event = <E extends JarvisEvent>(e: Omit<E, "seq" | "at"> & { at?: string }): E =>
  ({ seq: ++seq, at: at(), ...e }) as E;
