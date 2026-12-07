import { seedProfile } from "../brain/seed.js";
import { TimerService } from "../timers/timer-service.js";
import { timerTools } from "../timers/timer-tools.js";
import { openTools } from "../system/open-tools.js";
import { EmailService } from "../email/email-service.js";
import { DatabaseService } from "../databases/database-service.js";
import type { DbDrivers } from "../databases/drivers.js";
import { Vault } from "../vault/vault.js";
import { emailTools } from "../email/email-tools.js";
import { GithubRepos } from "../remote/github.js";
import { GithubIssues, TodoStore } from "../projects/issues.js";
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
import { SqliteArtifactOwners } from "../artifacts/artifact-owners.js";
import { AuditLog } from "../audit.js";
import { BrainHub } from "../brain/brain-hub.js";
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
import { JarvisDb, LEGACY_OWNER } from "../db/database.js";
import { UserDirectory } from "../db/users.js";
import { WorkspaceAccess } from "../db/workspace-access.js";
import { migrateJson } from "../db/migrate-json.js";
import { eventTaskId } from "../events/task-of.js";
import type { JarvisEvent } from "@superskill/protocol";
import { PairingManager } from "../security/pairing.js";
import { RateLimiter } from "../security/ratelimit.js";
import { IdempotencyStore } from "../tasks/idempotency.js";
import { createSpeechService, createTtsService, daemonVocabulary, type SpeechOverrides } from "../speech/create.js";
import { personaProvider } from "../persona/persona.js";
import { ScheduleService } from "../schedules/schedule-service.js";
import { ProjectFiles } from "../projects/context-files.js";
import { PermissionGate } from "../tasks/permission-gate.js";
import { TaskService } from "../tasks/task-service.js";
import { TaskStore, ownerOf } from "../tasks/task-store.js";
import { systemClock, type Clock } from "../util/clock.js";
import { VERSION } from "../version.js";
import { HubService } from "../hub/hub-service.js";
import { LibraryService } from "../library/library-service.js";
import { LogBuffer } from "../logs/log-buffer.js";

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
  /** Database drivers (tests pass fakes). */
  dbDrivers?: DbDrivers;
  /** Keep a copy of console output for Settings > Logs (default true; tests leave console alone). */
  captureLogs?: boolean;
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
  // First, so the startup lines (migrations, workspaces) are in the log viewer too.
  const logs = new LogBuffer(clock);
  const releaseConsole = o.captureLogs === false ? () => undefined : logs.captureConsole();
  const config = new ConfigStore(o.home);
  config.init();
  const p = config.paths;
  const db = new JarvisDb(p.db);
  const migrated = migrateJson(db, p);
  for (const [name, n] of Object.entries(migrated.imported)) console.error(`jarvis: moved ${n} ${name} from JSON into ${p.db}`);
  const users = new UserDirectory(db, p.avatarsDir);
  const access = new WorkspaceAccess(db, config);
  const store = new TaskStore(db);
  store.loadAll();
  const bus = new EventBus(store.maxSeq(), undefined, clock);
  let tasks: TaskService | null = null;
  const approvals = new ApprovalManager({
    bus,
    clock,
    timeoutMs: () => config.get().approvalTimeoutMs,
    onChange: (id) => tasks?.refreshApprovalStatus(id),
    ownerOf: (taskId) => tasks?.ownerOf(taskId) ?? null,
  });
  // Personal memory per user (brain/users/<id>) plus a team section both share (brain/team).
  const brain = new BrainHub(p.brainDir, clock);
  // Set once the Hub exists (below); team writes before that (seeding) need no feed line.
  let hubNote: (by: string, text: string) => void = () => undefined;
  // "Save this to shared memory": the others hear about it the moment it is written.
  brain.onTeamWrite((page, by) => {
    const others = db.users().map((u) => u.id).filter((id) => id !== by);
    const byName = db.users().find((u) => u.id === by)?.name;
    bus.publish({ type: "shared", kind: "brain", id: page.slug, title: page.title, by, ...(byName ? { byName } : {}) }, others);
    bus.publish({ type: "changed", resource: "brain", id: page.slug });
    hubNote(by, `saved to shared memory: ${page.title}`);
  });
  const everyone = () => brain.users(db.users().map((u) => u.id)).map((id) => brain.for(id));
  for (const u of db.users()) seedProfile(brain.for(u.id), u.id === LEGACY_OWNER ? (config.get().user.name ?? u.name) : u.name);
  try {
    // Memory is a few living pages: older one-page-per-chat notes fold into their projects.
    const moved = everyone().reduce((n, b) => n + consolidateChatNotes(b), 0);
    if (moved) console.error(`jarvis: folded ${moved} chat notes into project pages (moved to brain/.archive)`);
  } catch (e) {
    console.error(`jarvis: memory tidy-up skipped: ${(e as Error).message}`);
  }
  const projectFiles = new ProjectFiles(p.projectsDir);
  const artifacts = new ArtifactService(new ArtifactStore(p.artifactsDir, clock), bus, new SqliteArtifactOwners(db, (taskId) => tasks?.ownerOf(taskId) ?? null));
  // The Hub: what people chose to share with each other, plus everyone's activity feed.
  // Each user's Library: uploads and chat images, the same on all their devices.
  const library = new LibraryService({ db, dir: p.libraryDir, bus, clock });
  const hub = new HubService({ db, dir: p.hubDir, artifacts, brain, bus, clock, library });
  hubNote = (by, text) => hub.note(by, text);
  const email = new EmailService({ config, clock, log: (l) => console.error(l) });
  // The vault and the connections that use its secrets, each user's own.
  let databases: DatabaseService | null = null;
  const vault = new Vault({ db, key: p.vaultKey, clock, usedBy: (userId, secretId) => databases?.usedBy(userId, secretId) ?? [] });
  databases = new DatabaseService({ db, vault, jarvisHome: p.home, clock, projects: (userId) => access.list(userId), ...(o.dbDrivers ? { drivers: o.dbDrivers } : {}) });
  if (o.startSchedules !== false) databases.start();
  const dbService = databases;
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
    tools: [...jarvisTools({ brain: (taskId) => brain.for((taskId && tasks?.ownerOf(taskId)) || LEGACY_OWNER), artifacts }), ...emailTools(email, (taskId) => tasks?.ownerOf(taskId) ?? null), ...timerTools(timers), ...openTools()],
    context: (prompt, ws, userId) => {
      const b = config.get().brain;
      const fromBrain = b.enabled ? brainContext(brain.for(userId), `${ws.name} ${prompt}`, { pages: b.contextPages, chars: b.contextChars }) : "";
      return [projectFiles.context(ws.id), fromBrain].filter(Boolean).join("\n\n");
    },
    persona: personaProvider(config),
    canUseWorkspace: (userId, wsId) => access.canUse(userId, wsId),
    clock,
  });
  const taskService = tasks;
  taskService.onFinished((task, rec, ws) => {
    if (!config.get().brain.enabled) return;
    writeTaskDigest(brain.for(ownerOf(rec)), task, ws, rec.filesTouched, taskService.chatRoot(task.id));
    // The chat may have written memory too (brain_put): the owner's Memory screen refreshes.
    bus.publish({ type: "changed", resource: "brain", id: null }, [ownerOf(rec)]);
  });
  // A deleted conversation takes its digest with it; pages you pinned stay.
  taskService.onRemoved((id) => {
    // The chat is gone, so its owner is too: look in every user's memory.
    for (const b of everyone()) {
      b.forgetTask(id);
      forgetChatLines(b, id);
    }
    // What a deleted chat showed goes with it, unless you pinned it to keep.
    for (const a of artifacts.list({ taskId: id, pinned: false })) {
      artifacts.delete(a.id);
      hub.forgetRef("artifact", a.id);
    }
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
    db,
    clock,
    createTask: (req, by, userId) => taskService.create(req, by, userId),
    checkWorkspace: (id, userId) => {
      if (!config.workspace(id) || (userId !== undefined && !access.canUse(userId, id))) throw new ServiceError(404, ProblemCode.workspaceNotAllowed, "Unknown workspace", `Workspace "${id}" is not configured on this computer.`);
    },
    onError: (s, err) => console.error(`jarvis: schedule "${s.title}" could not start: ${err instanceof Error ? err.message : String(err)}`),
    log: (line) => console.error(`jarvis: ${line}`),
  });
  if (o.startSchedules !== false) schedules.start();
  // Deleted chats wait in Archived for TRASH_DAYS, then go for good: checked at start and hourly.
  let purgeTimer: ReturnType<typeof setInterval> | null = null;
  if (o.startSchedules !== false) {
    const purge = (): void => {
      const n = taskService.purgeExpired();
      if (n) console.error(`jarvis: removed ${n} deleted chat${n === 1 ? "" : "s"} for good`);
    };
    purge();
    purgeTimer = setInterval(purge, 60 * 60 * 1000);
    purgeTimer.unref?.();
  }
  const github = new GithubRepos(config);
  const todos = new TodoStore(db);
  // Asks gh once now, so Settings shows the GitHub sign-in at once instead of "Checking…".
  if (o.startSchedules !== false) github.warm();
  const devices = new DeviceStore(db, { clock });
  /** Who may hear an event: the publisher's audience, else the owner of the task it is about. */
  const canSee = (userId: string, e: JarvisEvent): boolean => {
    const audience = bus.audienceOf(e.seq);
    if (audience) return audience.includes(userId);
    const taskId = eventTaskId(e);
    if (taskId) return taskService.ownerOf(taskId) === userId;
    // Events about no one in particular (an action ran on the computer): everyone.
    return true;
  };
  const changed: HttpDeps["changed"] = (who, resource, id) => {
    const audience = who === null ? users.list().map((u) => u.id) : typeof who === "string" ? [who] : who;
    bus.publish({ type: "changed", resource, id }, audience);
  };
  const streams = new StreamRegistry();
  const speech = createSpeechService(config, daemonVocabulary(config, { titlesUnder: (prefix) => everyone().flatMap((b) => b.personal.titlesUnder(prefix)).concat(brain.team.titlesUnder(prefix)) }, agents), o.speech);
  const tts = createTtsService(config, o.speech);
  const deps: HttpDeps = {
    version: VERSION,
    config,
    db,
    users,
    access,
    changed,
    canSee,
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
    hub,
    library,
    logs,
    artifacts,
    actions,
    gestures: new GestureStore(p.gestures, (id) => actions.exists(id)),
    speech,
    tts,
    schedules,
    projectFiles,
    github,
    todos,
    issues: new GithubIssues(),
    email,
    databases: dbService,
    vault,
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
      if (purgeTimer) clearInterval(purgeTimer);
      email.stop();
      await dbService.shutdown();
      timers.stop();
      streams.closeAll();
      approvals.shutdown();
      await taskService.shutdown();
      await Promise.all([speech.dispose(), tts.dispose()]);
      devices.flush();
      store.flushAll();
      db.close();
      releaseConsole();
    },
  };
}
