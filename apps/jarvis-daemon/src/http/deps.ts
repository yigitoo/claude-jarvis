import type { EmailService } from "../email/email-service.js";
import type { DatabaseService } from "../databases/database-service.js";
import type { Vault } from "../vault/vault.js";
import type { CheckServerResponse, JarvisEvent } from "@superskill/protocol";
import type { JarvisDb } from "../db/database.js";
import type { UserDirectory } from "../db/users.js";
import type { WorkspaceAccess } from "../db/workspace-access.js";
import type { GithubRepos } from "../remote/github.js";
import type { GithubIssues, TodoStore } from "../projects/issues.js";
import type { ActionService } from "../actions/action-service.js";
import type { AgentRegistry } from "../agents/registry.js";
import type { ApprovalManager } from "../approvals/approvals.js";
import type { ArtifactService } from "../artifacts/artifact-service.js";
import type { AuditLog } from "../audit.js";
import type { BrainHub } from "../brain/brain-hub.js";
import type { HubService } from "../hub/hub-service.js";
import type { LibraryService } from "../library/library-service.js";
import type { LogBuffer } from "../logs/log-buffer.js";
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

/** What changed, for the live channel: the app refetches that list. */
export type ChangedResource = Extract<JarvisEvent, { type: "changed" }>["resource"];

/** Everything the HTTP layer needs, injected by the composition root (daemon.ts) or tests. */
export interface HttpDeps {
  version: string;
  config: ConfigStore;
  db: JarvisDb;
  users: UserDirectory;
  /** Project membership: which projects a user sees and may work in. */
  access: WorkspaceAccess;
  /** Tell these users' devices that a list changed (null: everyone on the hub). */
  changed: (users: string | readonly string[] | null, resource: ChangedResource, id: string | null) => void;
  /** Whether this user's devices may hear this event. */
  canSee: (userId: string, e: JarvisEvent) => boolean;
  devices: DeviceStore;
  pairing: PairingManager;
  pairLimiter: RateLimiter;
  authFailureLimiter: RateLimiter;
  tasks: TaskService;
  idempotency: IdempotencyStore;
  approvals: ApprovalManager;
  bus: EventBus;
  agents: AgentRegistry;
  brain: BrainHub;
  hub: HubService;
  /** Each user's files (uploads and chat images). */
  library: LibraryService;
  logs: LogBuffer;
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
  todos: TodoStore;
  issues: GithubIssues;
  /** Mail: account, outbox (scheduled sends), templates. */
  email: EmailService;
  /** Each user's database connections, browsing and queries. */
  databases: DatabaseService;
  /** Each user's secrets, encrypted at rest. */
  vault: Vault;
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
