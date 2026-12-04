import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ActionService } from "../actions/action-service.js";
import { execFileExecutor, type CommandExecutor } from "../actions/exec.js";
import type { Platform } from "../actions/os-commands.js";
import { builtinRunners } from "../actions/runners/index.js";
import { builtinAdapters } from "../agents/index.js";
import { AgentRegistry } from "../agents/registry.js";
import type { AgentAdapter } from "../agents/types.js";
import { ApprovalManager } from "../approvals/approvals.js";
import { ArtifactService } from "../artifacts/artifact-service.js";
import { ArtifactStore } from "../artifacts/artifact-store.js";
import { AuditLog } from "../audit.js";
import { BrainStore } from "../brain/brain-store.js";
import { brainContext } from "../brain/context.js";
import { writeTaskDigest } from "../brain/digest.js";
import { ConfigStore } from "../config/config.js";
import { AUTH_FAILURE_LIMIT_PER_WINDOW, PAIR_RATE_LIMIT_PER_WINDOW, RATE_LIMIT_WINDOW_MS, SSE_HEARTBEAT_MS } from "../constants.js";
import { EventBus } from "../events/bus.js";
import { GestureStore } from "../gestures/gesture-store.js";
import { StreamRegistry, type HttpDeps } from "../http/deps.js";
import { jarvisTools } from "../mcp/jarvis-tools.js";
import { DeviceStore } from "../security/devices.js";
import { PairingManager } from "../security/pairing.js";
import { RateLimiter } from "../security/ratelimit.js";
import { IdempotencyStore } from "../tasks/idempotency.js";
import { createSpeechService, createTtsService, daemonVocabulary, type SpeechOverrides } from "../speech/create.js";
import { personaProvider } from "../persona/persona.js";
import { PermissionGate } from "../tasks/permission-gate.js";
import { TaskService } from "../tasks/task-service.js";
import { TaskStore } from "../tasks/task-store.js";
import { systemClock, type Clock } from "../util/clock.js";
import { VERSION } from "../version.js";

export interface ContainerOptions {
  home: string;
  /** Override adapters (tests inject a fake runner). */
  adapters?: AgentAdapter[];
  exec?: CommandExecutor;
  platform?: Platform;
  clock?: Clock;
  adminSecret?: string | null;
  heartbeatMs?: number;
  /** Speech test seams (catalog, fetcher, binary lookup). */
  speech?: SpeechOverrides;
}

/** Default PWA location: apps/jarvis-app/dist next to this package (works from src/ and dist/). */
function defaultAppDir(): string | null {
  const dir = fileURLToPath(new URL("../../../jarvis-app/dist", import.meta.url));
  const fromDist = fileURLToPath(new URL("../../jarvis-app/dist", import.meta.url));
  return [dir, fromDist].find((p) => existsSync(p)) ?? null;
}

export interface Container {
  deps: HttpDeps;
  config: ConfigStore;
  tasks: TaskService;
  shutdown(): Promise<void>;
}

/** Composition root: wires stores, services and adapters (the only place that knows concrete classes). */
export function createContainer(o: ContainerOptions): Container {
  const clock = o.clock ?? systemClock;
  const config = new ConfigStore(o.home);
  config.init();
  const p = config.paths;
  const store = new TaskStore(p.tasksDir);
  store.loadAll();
  const bus = new EventBus(store.maxSeq(), undefined, clock);
  let tasks: TaskService | null = null;
  const approvals = new ApprovalManager({ bus, clock, timeoutMs: () => config.get().approvalTimeoutMs, onChange: (id) => tasks?.refreshApprovalStatus(id) });
  const brain = new BrainStore(p.brainDir, clock);
  const artifacts = new ArtifactService(new ArtifactStore(p.artifactsDir, clock), bus);
  const agents = new AgentRegistry(o.adapters ?? builtinAdapters(() => config.get()), () => config.get().defaultAgent);
  tasks = new TaskService({
    store,
    bus,
    approvals,
    gate: new PermissionGate(approvals, () => config.get()),
    agents,
    config,
    tools: jarvisTools({ brain, artifacts }),
    context: (prompt, ws) => {
      const b = config.get().brain;
      return b.enabled ? brainContext(brain, `${ws.name} ${prompt}`, { pages: b.contextPages, chars: b.contextChars }) : "";
    },
    persona: personaProvider(config),
    clock,
  });
  const taskService = tasks;
  taskService.onFinished((task, rec, ws) => {
    if (config.get().brain.enabled) writeTaskDigest(brain, task, ws, rec.filesTouched);
  });
  taskService.start();
  const runners = builtinRunners({
    exec: o.exec ?? execFileExecutor,
    platform: o.platform ?? process.platform,
    workspaces: () => config.get().workspaces,
    createTask: (req, by) => taskService.create(req, by),
  });
  const actions = new ActionService(config, runners, bus);
  const devices = new DeviceStore(p.devices, { clock });
  const streams = new StreamRegistry();
  const speech = createSpeechService(config, daemonVocabulary(config, brain, agents), o.speech);
  const tts = createTtsService(config, o.speech);
  const deps: HttpDeps = {
    version: VERSION,
    config,
    devices,
    pairing: new PairingManager(clock),
    pairLimiter: new RateLimiter(PAIR_RATE_LIMIT_PER_WINDOW, RATE_LIMIT_WINDOW_MS, clock),
    authFailureLimiter: new RateLimiter(AUTH_FAILURE_LIMIT_PER_WINDOW, RATE_LIMIT_WINDOW_MS, clock),
    tasks: taskService,
    idempotency: new IdempotencyStore(p.idempotency, clock),
    approvals,
    bus,
    agents,
    brain,
    artifacts,
    actions,
    gestures: new GestureStore(p.gestures, (id) => actions.exists(id)),
    speech,
    tts,
    audit: new AuditLog(p.audit, clock),
    adminSecret: o.adminSecret ?? null,
    appDir: config.get().appDir ?? defaultAppDir(),
    heartbeatMs: o.heartbeatMs ?? SSE_HEARTBEAT_MS,
    streams,
  };
  return {
    deps,
    config,
    tasks: taskService,
    async shutdown() {
      streams.closeAll();
      approvals.shutdown();
      await taskService.shutdown();
      await Promise.all([speech.dispose(), tts.dispose()]);
      devices.flush();
    },
  };
}
