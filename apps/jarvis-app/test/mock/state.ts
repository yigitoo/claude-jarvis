import type { TtsRequest } from "@superskill/protocol";
import type { Action, Approval, Artifact, Device, GestureBinding, Health, JarvisEvent, Task, Workspace } from "@superskill/protocol";
import { EventBus } from "./bus.ts";

export interface TaskRecord {
  task: Task;
  events: JarvisEvent[];
}
export interface ArtifactRecord {
  artifact: Artifact;
  content: unknown;
  html?: string;
}

/** Everything the mock daemon knows. Mutated by routes and the scenario runner. */
export class MockState {
  readonly bus = new EventBus();
  health!: Health;
  workspaces: Workspace[] = [];
  devices = new Map<string, Device & { token: string }>();
  pairCodes = new Set<string>();
  tasks = new Map<string, TaskRecord>();
  approvals = new Map<string, Approval>();
  approvalWaiters = new Map<string, (a: Approval) => void>();
  artifacts = new Map<string, ArtifactRecord>();
  actions: Action[] = [];
  gestures: GestureBinding[] = [];
  idempotency = new Map<string, string>();
  /** Local speech-to-text is ready (MOCK_SPEECH=off turns it off). */
  speechReady = process.env.MOCK_SPEECH !== "off";
  /** Speech out: MOCK_TTS = kokoro (default) | browser | off | starting. */
  tts = (process.env.MOCK_TTS ?? "kokoro") as "kokoro" | "browser" | "off" | "starting";
  /** Every accepted POST /v1/speech/tts body, in order (e2e checks the queue). */
  ttsRequests: TtsRequest[] = [];
  private counter = 100;

  nextId(prefix: string): string {
    return `${prefix}_${(++this.counter).toString(36)}`;
  }

  deviceByToken(token: string | undefined) {
    if (!token) return undefined;
    return [...this.devices.values()].find((d) => d.token === token);
  }

  /** Emit live and append to the task's own log when it belongs to one. */
  emit(draft: Parameters<EventBus["emit"]>[0]): JarvisEvent {
    const e = this.bus.emit(draft);
    this.attach(e);
    return e;
  }

  record(draft: Parameters<EventBus["record"]>[0], at: string): JarvisEvent {
    const e = this.bus.record(draft, at);
    this.attach(e);
    return e;
  }

  private attach(e: JarvisEvent) {
    const taskId =
      e.type === "task.text" || e.type === "task.tool" || e.type === "task.tool_result"
        ? e.taskId
        : e.type === "approval.requested" || e.type === "approval.resolved"
          ? e.approval.taskId
          : e.type === "artifact.updated"
            ? e.artifact.taskId
            : null;
    if (taskId) this.tasks.get(taskId)?.events.push(e);
  }
}
