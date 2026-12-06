import type { EmailService } from "../email/email-service.js";
import type { CheckServerResponse } from "@superskill/protocol";
import type { GithubRepos } from "../remote/github.js";
import type { ActionService } from "../actions/action-service.js";
import type { AgentRegistry } from "../agents/registry.js";
import type { ApprovalManager } from "../approvals/approvals.js";
import type { ArtifactService } from "../artifacts/artifact-service.js";
import type { AuditLog } from "../audit.js";
import type { BrainStore } from "../brain/brain-store.js";
import type { ConfigStore } from "../config/config.js";
import type { EventBus } from "../events/bus.js";
import type { GestureStore } from "../gestures/gesture-store.js";
import type { DeviceStore } from "../security/devices.js";
import type { PairingManager } from "../security/pairing.js";
import type { RateLimiter } from "../security/ratelimit.js";
import type { SpeechService } from "../speech/speech-service.js";
import type { TtsService } from "../speech/tts/tts-service.js";
import type { ScheduleService } from "../schedules/schedule-service.js";
import type { IdempotencyStore } from "../tasks/idempotency.js";
import type { TaskService } from "../tasks/task-service.js";
import type { ProjectFiles } from "../projects/context-files.js";

/** Everything the HTTP layer needs, injected by the composition root (daemon.ts) or tests. */
export interface HttpDeps {
  version: string;
  config: ConfigStore;
  devices: DeviceStore;
  pairing: PairingManager;
  pairLimiter: RateLimiter;
  authFailureLimiter: RateLimiter;
  tasks: TaskService;
  idempotency: IdempotencyStore;
  approvals: ApprovalManager;
  bus: EventBus;
  agents: AgentRegistry;
  brain: BrainStore;
  artifacts: ArtifactService;
  actions: ActionService;
  gestures: GestureStore;
  speech: SpeechService;
  /** Speech out (text-to-speech). */
  tts: TtsService;
  /** Scheduled tasks. */
  schedules: ScheduleService;
  /** Context files attached to projects from the app. */
  projectFiles: ProjectFiles;
  /** GitHub repositories through the gh CLI (list, clone into ~/.jarvis/repos). */
  github: GithubRepos;
  /** Mail: account, outbox (scheduled sends), templates. */
  email: EmailService;
  /** One SSH probe of a server folder (reachable, folder exists, agents installed). */
  checkServer: (host: string, path: string) => Promise<CheckServerResponse>;
  audit: AuditLog;
  /** Local admin secret for CLI -> daemon calls (null disables admin routes). */
  adminSecret: string | null;
  /** Built PWA directory, if present. */
  appDir: string | null;
  heartbeatMs: number;
  /** Lets revocation close the device's open event streams. */
  streams: StreamRegistry;
}

/** Tracks open SSE streams per device so revoking a device cuts its live connection. */
export class StreamRegistry {
  private byDevice = new Map<string, Set<() => void>>();

  add(deviceId: string, close: () => void): () => void {
    const set = this.byDevice.get(deviceId) ?? new Set<() => void>();
    set.add(close);
    this.byDevice.set(deviceId, set);
    return () => {
      set.delete(close);
    };
  }

  closeDevice(deviceId: string): void {
    for (const close of this.byDevice.get(deviceId) ?? []) close();
    this.byDevice.delete(deviceId);
  }

  closeAll(): void {
    for (const id of [...this.byDevice.keys()]) this.closeDevice(id);
  }
}
