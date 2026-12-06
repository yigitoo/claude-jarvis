import { seedProfile } from "../brain/seed.js";
import { TimerService } from "../timers/timer-service.js";
import { timerTools } from "../timers/timer-tools.js";
import { openTools } from "../system/open-tools.js";
import { EmailService } from "../email/email-service.js";
import { emailTools } from "../email/email-tools.js";
import { GithubRepos } from "../remote/github.js";
import { checkServer } from "../remote/ssh.js";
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
import { consolidateChatNotes, forgetChatLines, writeTaskDigest } from "../brain/digest.js";
import { ConfigStore } from "../config/config.js";
import { ProblemCode, ServiceError } from "../errors.js";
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
import { ScheduleService } from "../schedules/schedule-service.js";
import { ProjectFiles } from "../projects/context-files.js";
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
  /** Run the schedule timer (default true; tests drive tick() themselves). */
  startSchedules?: boolean;
  /** Server probe seam (tests answer without SSH). */
  checkServer?: (host: string, path: string) => Promise<import("@superskill/protocol").CheckServerResponse>;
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
  seedProfile(brain, config.get().user.name);
  try {
    // Memory is a few living pages: older one-page-per-chat notes fold into their projects.
    const moved = consolidateChatNotes(brain);
    if (moved) console.error(`jarvis: folded ${moved} chat notes into project pages (moved to brain/.archive)`);
  } catch (e) {
    console.error(`jarvis: memory tidy-up skipped: ${(e as Error).message}`);
  }
  const projectFiles = new ProjectFiles(p.projectsDir);
  const artifacts = new ArtifactService(new ArtifactStore(p.artifactsDir, clock), bus);
  const email = new EmailService({ config, clock, log: (l) => console.error(l) });
  if (o.startSchedules !== false) email.start();
  const timers = new TimerService({ bus, ...(o.startSchedules === false ? { ring: () => undefined } : {}) });
  const agents = new AgentRegistry(o.adapters ?? builtinAdapters(() => config.get()), () => config.get().defaultAgent);
  tasks = new TaskService({
    store,
    bus,
    approvals,
    gate: new PermissionGate(approvals, () => config.get()),
    agents,
    config,
    // Mail tools only here: in-process tasks pass every call through the phone approval gate.
    tools: [...jarvisTools({ brain, artifacts }), ...emailTools(email), ...timerTools(timers), ...openTools()],
    context: (prompt, ws) => {
      const b = config.get().brain;
      const fromBrain = b.enabled ? brainContext(brain, `${ws.name} ${prompt}`, { pages: b.contextPages, chars: b.contextChars }) : "";
      return [projectFiles.context(ws.id), fromBrain].filter(Boolean).join("\n\n");
    },
    persona: personaProvider(config),
    clock,
  });
  const taskService = tasks;
  taskService.onFinished((task, rec, ws) => {
    if (config.get().brain.enabled) writeTaskDigest(brain, task, ws, rec.filesTouched, taskService.chatRoot(task.id));
  });
  // A deleted conversation takes its digest with it; pages you pinned stay.
  taskService.onRemoved((id) => {
    void brain.forgetTask(id);
    forgetChatLines(brain, id);
    // What a deleted chat showed goes with it, unless you pinned it to keep.
    for (const a of artifacts.list({ taskId: id, pinned: false })) artifacts.delete(a.id);
  });
  taskService.start();
  const runners = builtinRunners({
    exec: o.exec ?? execFileExecutor,
    platform: o.platform ?? process.platform,
    workspaces: () => config.get().workspaces,
    createTask: (req, by) => taskService.create(req, by),
  });
  const actions = new ActionService(config, runners, bus);
  const schedules = new ScheduleService({
    file: p.schedules,
    clock,
    createTask: (req, by) => taskService.create(req, by),
    checkWorkspace: (id) => {
      if (!config.workspace(id)) throw new ServiceError(404, ProblemCode.workspaceNotAllowed, "Unknown workspace", `Workspace "${id}" is not configured on this computer.`);
    },
    onError: (s, err) => console.error(`jarvis: schedule "${s.title}" could not start: ${err instanceof Error ? err.message : String(err)}`),
    log: (line) => console.error(`jarvis: ${line}`),
  });
  if (o.startSchedules !== false) schedules.start();
  const github = new GithubRepos(config);
  // Asks gh once now, so Settings shows the GitHub sign-in at once instead of "Checking…".
  if (o.startSchedules !== false) github.warm();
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
    schedules,
    projectFiles,
    github,
    email,
    checkServer: o.checkServer ?? ((host, path) => checkServer(host, path)),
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
      schedules.stop();
      email.stop();
      timers.stop();
      streams.closeAll();
      approvals.shutdown();
      await taskService.shutdown();
      await Promise.all([speech.dispose(), tts.dispose()]);
      devices.flush();
    },
  };
}
