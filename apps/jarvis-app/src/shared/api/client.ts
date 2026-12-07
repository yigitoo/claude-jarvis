/**
 * The only module that knows the daemon's endpoints. Every response is validated with
 * the zod schemas from @superskill/protocol, so contract drift fails loudly here.
 */
import { z } from "zod";
import { databaseApi } from "./databases";

const CreatedIssueSchema = z.object({ number: z.number().int(), url: z.string() });
import {
  AgentSkillsResponseSchema,
  WorkspaceDirSchema,
  WorkspacePathsSchema,
  WorkspaceFileContentSchema,
  WriteWorkspaceFileRequestSchema,
  type WriteWorkspaceFileRequest,
  SystemStatsSchema,
  WeatherSchema,
  type AgentId,
  ConfigureEmailRequestSchema,
  type ConfigureEmailRequest,
  EmailDraftSchema,
  type EmailDraft,
  EmailStatusSchema,
  EmailTemplateSchema,
  OutboxItemSchema,
  SaveEmailTemplateRequestSchema,
  type SaveEmailTemplateRequest,
  AddServerRequestSchema,
  type AddServerRequest,
  CheckServerResponseSchema,
  CloneGithubRepoRequestSchema,
  TodoListSchema,
  TodoSchema,
  CreateTodoRequestSchema,
  PatchTodoRequestSchema,
  type PatchTodoRequest,
  IssueListSchema,
  type IssueState,
  CreateIssueRequestSchema,
  PatchIssueRequestSchema,
  CreateProjectRequestSchema,
  type CreateProjectRequest,
  GithubReposResponseSchema,
  ServerTargetSchema,
  type ServerTarget,
  SshHostsResponseSchema,
  AddWorkspaceFileRequestSchema,
  CreateActionRequestSchema,
  type CreateActionRequest,
  PatchWorkspaceRequestSchema,
  type PatchWorkspaceRequest,
  ActionSchema,
  ApprovalSchema,
  ArtifactContentSchema,
  ArtifactSchema,
  BrainPageDetailSchema,
  HubActivitySchema,
  MeSchema,
  UserPrefsSchema,
  TrashTasksRequestSchema,
  TrashTasksResultSchema,
  UpdateMeRequestSchema,
  PutUserPrefsRequestSchema,
  PutAvatarRequestSchema,
  SetWorkspaceMembersRequestSchema,
  DaemonLogLineSchema,
  DevicePairCodeSchema,
  HubItemDetailSchema,
  HubItemSchema,
  ShareToHubRequestSchema,
  type ShareToHubRequest,
  BrainPageSchema,
  CreateTaskRequestSchema,
  DeviceSchema,
  HealthSchema,
  PairRequestSchema,
  PairResponseSchema,
  ResolveApprovalRequestSchema,
  RunActionRequestSchema,
  RunActionResponseSchema,
  TaskDetailSchema,
  TaskPageSchema,
  TaskSchema,
  WorkspaceSchema,
  GestureBindingsSchema,
  IDEMPOTENCY_KEY_HEADER,
  LAST_EVENT_ID_HEADER,
  type Approval,
  type GestureBinding,
  type TaskStatus,
  PatchArtifactRequestSchema,
  type PatchArtifactRequest,
  SpeechStatusSchema,
  TranscriptionResultSchema,
  type TranscriptionQuery,
  TtsRequestSchema,
  TtsStatusSchema,
  type TtsRequest,
  PatchTaskRequestSchema,
  RenameComputerRequestSchema,
  type PatchTaskRequest,
  ScheduleSchema,
  SchedulesSchema,
  CreateScheduleRequestSchema,
  PatchScheduleRequestSchema,
  type CreateScheduleRequest,
  type PatchScheduleRequest,
  LibraryFileSchema,
  LibraryFolderSchema,
  LibraryFolderRequestSchema,
  LibraryListingSchema,
  PatchLibraryFileRequestSchema,
  UploadLibraryFileRequestSchema,
  type PatchLibraryFileRequest,
  type UploadLibraryFileRequest,
} from "@superskill/protocol";
import { createHttp, type HttpOptions } from "./http";

export interface ListTasksParams {
  workspaceId?: string;
  status?: TaskStatus;
  cursor?: string;
  limit?: number;
  /** true: only archived tasks (the history leaves them out). */
  archived?: boolean;
}

export function createApiClient(opts: HttpOptions = {}) {
  const http = createHttp(opts);
  const id = (value: string) => ({ params: { id: value } });

  return {
    health: (signal?: AbortSignal) => http.json(HealthSchema, "health", { signal }),
    pair: (req: z.input<typeof PairRequestSchema>) => http.json(PairResponseSchema, "pair", { body: PairRequestSchema.parse(req) }),

    devices: () => http.json(z.array(DeviceSchema), "devices"),
    revokeDevice: (deviceId: string) => http.empty("revokeDevice", id(deviceId)),
    renameComputer: (name: string) => http.json(HealthSchema, "renameComputer", { body: RenameComputerRequestSchema.parse({ name }) }),
    workspaces: () => http.json(z.array(WorkspaceSchema), "workspaces"),
    patchWorkspace: (workspaceId: string, body: PatchWorkspaceRequest) => http.json(WorkspaceSchema, "patchWorkspace", { ...id(workspaceId), body: PatchWorkspaceRequestSchema.parse(body) }),
    addWorkspaceFile: (workspaceId: string, name: string, data: string) => http.json(WorkspaceSchema, "addWorkspaceFile", { ...id(workspaceId), body: AddWorkspaceFileRequestSchema.parse({ name, data }) }),
    deleteWorkspaceFile: (workspaceId: string, name: string) => http.json(WorkspaceSchema, "deleteWorkspaceFile", { params: { id: workspaceId, name } }),
    listWorkspaceDir: (workspaceId: string, path: string, signal?: AbortSignal) => http.json(WorkspaceDirSchema, "listWorkspaceDir", { ...id(workspaceId), query: { path }, signal }),
    listWorkspacePaths: (workspaceId: string, signal?: AbortSignal) => http.json(WorkspacePathsSchema, "listWorkspacePaths", { ...id(workspaceId), signal }),
    readWorkspaceFile: (workspaceId: string, path: string, signal?: AbortSignal) => http.json(WorkspaceFileContentSchema, "readWorkspaceFile", { ...id(workspaceId), query: { path }, signal }),
    listTodos: (workspaceId: string) => http.json(TodoListSchema, "listTodos", id(workspaceId)),
    createTodo: (workspaceId: string, title: string) => http.json(TodoSchema, "createTodo", { ...id(workspaceId), body: CreateTodoRequestSchema.parse({ title }) }),
    patchTodo: (workspaceId: string, todoId: string, patch: PatchTodoRequest) => http.json(TodoSchema, "patchTodo", { params: { id: workspaceId, todoId }, body: PatchTodoRequestSchema.parse(patch) }),
    deleteTodo: (workspaceId: string, todoId: string) => http.empty("deleteTodo", { params: { id: workspaceId, todoId } }),
    listIssues: (workspaceId: string, state: IssueState, signal?: AbortSignal) => http.json(IssueListSchema, "listIssues", { ...id(workspaceId), query: { state }, signal }),
    createIssue: (workspaceId: string, title: string, body: string) => http.json(CreatedIssueSchema, "createIssue", { ...id(workspaceId), body: CreateIssueRequestSchema.parse({ title, body }) }),
    patchIssue: (workspaceId: string, number: number, state: IssueState) => http.empty("patchIssue", { params: { id: workspaceId, number: String(number) }, body: PatchIssueRequestSchema.parse({ state }) }),
    /** Any file's bytes, for the viewers (PDF, spreadsheets, documents, images). */
    readWorkspaceRaw: (workspaceId: string, path: string, signal?: AbortSignal) => http.bytes("readWorkspaceRaw", { ...id(workspaceId), query: { path }, signal, headers: { Accept: "application/octet-stream, application/problem+json" } }),
    writeWorkspaceFile: (workspaceId: string, body: WriteWorkspaceFileRequest) => http.json(WorkspaceFileContentSchema, "writeWorkspaceFile", { ...id(workspaceId), body: WriteWorkspaceFileRequestSchema.parse(body) }),

    listTasks: (p: ListTasksParams = {}) => http.json(TaskPageSchema, "listTasks", { query: { ...p } }),
    getTask: (taskId: string) => http.json(TaskDetailSchema, "getTask", id(taskId)),
    /** Reuse the same key when retrying the same submission: the daemon returns the same task. */
    createTask: (req: z.input<typeof CreateTaskRequestSchema>, idempotencyKey: string) =>
      http.json(TaskSchema, "createTask", { body: CreateTaskRequestSchema.parse(req), headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey } }),
    cancelTask: (taskId: string) => http.json(TaskSchema, "cancelTask", id(taskId)),
    /** Rename, pin or archive a task. */
    patchTask: (taskId: string, patch: PatchTaskRequest) => http.json(TaskSchema, "patchTask", { ...id(taskId), body: PatchTaskRequestSchema.parse(patch) }),
    /** Delete a finished task for good. */
    deleteTask: (taskId: string) => http.empty("deleteTask", id(taskId)),
    trashTasks: (workspaceId: string) => http.json(TrashTasksResultSchema, "trashTasks", { body: TrashTasksRequestSchema.parse({ workspaceId }) }),

    listApprovals: (status: Approval["status"] = "pending") => http.json(z.array(ApprovalSchema), "listApprovals", { query: { status } }),
    resolveApproval: (approvalId: string, req: z.input<typeof ResolveApprovalRequestSchema>) =>
      http.json(ApprovalSchema, "resolveApproval", { ...id(approvalId), body: ResolveApprovalRequestSchema.parse(req) }),

    brainSearch: (q: string, limit = 30) => http.json(z.array(BrainPageSchema), "brainSearch", { query: { q, limit } }),
    brainPage: (slug: string) => http.json(BrainPageDetailSchema, "brainPage", { params: { slug } }),
    brainPages: () => http.json(z.array(BrainPageSchema), "brainPages"),
    brainPinned: () => http.json(z.array(BrainPageSchema), "brainPinned"),
    pinBrainPage: (slug: string, pinned: boolean) => http.json(BrainPageSchema, "patchBrainPage", { params: { slug }, body: { pinned } }),
    deleteBrainPage: (slug: string) => http.json(z.object({ ok: z.literal(true) }), "deleteBrainPage", { params: { slug } }),

    listActions: () => http.json(z.array(ActionSchema), "listActions"),
    createAction: (body: CreateActionRequest) => http.json(ActionSchema, "createAction", { body: CreateActionRequestSchema.parse(body) }),
    deleteAction: (actionId: string) => http.json(z.object({ ok: z.literal(true) }), "deleteAction", id(actionId)),
    runAction: (actionId: string, req: z.input<typeof RunActionRequestSchema>) =>
      http.json(RunActionResponseSchema, "runAction", { ...id(actionId), body: RunActionRequestSchema.parse(req) }),
    getGestures: () => http.json(GestureBindingsSchema, "getGestures"),
    putGestures: (bindings: GestureBinding[]) => http.json(GestureBindingsSchema, "putGestures", { body: GestureBindingsSchema.parse(bindings) }),

    listArtifacts: (q: { taskId?: string; pinned?: boolean } = {}) => http.json(z.array(ArtifactSchema), "listArtifacts", { query: q }),
    getArtifact: (artifactId: string) => http.json(ArtifactContentSchema, "getArtifact", id(artifactId)),
    viewArtifactHtml: (artifactId: string, signal?: AbortSignal) => http.text("viewArtifact", { ...id(artifactId), signal }),
    patchArtifact: (artifactId: string, patch: PatchArtifactRequest) =>
      http.json(ArtifactSchema, "patchArtifact", { ...id(artifactId), body: PatchArtifactRequestSchema.parse(patch) }),
    deleteArtifact: (artifactId: string) => http.empty("deleteArtifact", id(artifactId)),

    me: () => http.json(MeSchema, "me"),
    putAvatar: (data: string) => http.json(MeSchema, "putAvatar", { body: PutAvatarRequestSchema.parse({ data }) }),
    deleteAvatar: () => http.json(MeSchema, "deleteAvatar"),
    updateMe: (name: string) => http.json(MeSchema, "updateMe", { body: UpdateMeRequestSchema.parse({ name }) }),
    prefs: () => http.json(UserPrefsSchema, "getPrefs"),
    putPrefs: (prefs: Record<string, unknown>) => http.json(UserPrefsSchema, "putPrefs", { body: PutUserPrefsRequestSchema.parse({ prefs }) }),
    userAvatar: (userId: string, signal?: AbortSignal) => http.bytes("userAvatar", { ...id(userId), signal, headers: { Accept: "image/*, application/problem+json" } }),
    daemonLogs: (limit = 300) => http.json(z.array(DaemonLogLineSchema), "daemonLogs", { query: { limit } }),
    setWorkspaceMembers: (workspaceId: string, members: string[]) => http.json(WorkspaceSchema, "setWorkspaceMembers", { ...id(workspaceId), body: SetWorkspaceMembersRequestSchema.parse({ members }) }),
    createDevicePairCode: () => http.json(DevicePairCodeSchema, "createDevicePairCode"),
    hubItems: () => http.json(z.array(HubItemSchema), "hubItems"),
    hubItem: (itemId: string) => http.json(HubItemDetailSchema, "hubItem", id(itemId)),
    hubItemRaw: (itemId: string, signal?: AbortSignal) => http.bytes("hubItemRaw", { ...id(itemId), signal, headers: { Accept: "application/octet-stream, application/problem+json" } }),
    shareToHub: (req: ShareToHubRequest) => http.json(HubItemSchema, "shareToHub", { body: ShareToHubRequestSchema.parse(req) }),
    unshareHubItem: (itemId: string) => http.empty("unshareHubItem", id(itemId)),
    hubActivity: () => http.json(z.array(HubActivitySchema), "hubActivity"),

    library: () => http.json(LibraryListingSchema, "libraryList"),
    uploadLibraryFile: (req: UploadLibraryFileRequest) => http.json(LibraryFileSchema, "uploadLibraryFile", { body: UploadLibraryFileRequestSchema.parse(req) }),
    libraryFileRaw: (fileId: string, signal?: AbortSignal) => http.bytes("libraryFileRaw", { ...id(fileId), signal, headers: { Accept: "application/octet-stream, application/problem+json" } }),
    libraryFileThumb: (fileId: string, signal?: AbortSignal) => http.bytes("libraryFileThumb", { ...id(fileId), signal, headers: { Accept: "application/octet-stream, application/problem+json" } }),
    patchLibraryFile: (fileId: string, patch: PatchLibraryFileRequest) => http.json(LibraryFileSchema, "patchLibraryFile", { ...id(fileId), body: PatchLibraryFileRequestSchema.parse(patch) }),
    deleteLibraryFile: (fileId: string) => http.empty("deleteLibraryFile", id(fileId)),
    createLibraryFolder: (name: string) => http.json(LibraryFolderSchema, "createLibraryFolder", { body: LibraryFolderRequestSchema.parse({ name }) }),
    renameLibraryFolder: (folderId: string, name: string) => http.json(LibraryFolderSchema, "patchLibraryFolder", { ...id(folderId), body: LibraryFolderRequestSchema.parse({ name }) }),
    deleteLibraryFolder: (folderId: string) => http.empty("deleteLibraryFolder", id(folderId)),

    listSchedules: () => http.json(SchedulesSchema, "listSchedules"),
    createSchedule: (req: CreateScheduleRequest) => http.json(ScheduleSchema, "createSchedule", { body: CreateScheduleRequestSchema.parse(req) }),
    patchSchedule: (scheduleId: string, patch: PatchScheduleRequest) => http.json(ScheduleSchema, "patchSchedule", { ...id(scheduleId), body: PatchScheduleRequestSchema.parse(patch) }),
    deleteSchedule: (scheduleId: string) => http.empty("deleteSchedule", id(scheduleId)),

    githubRepos: () => http.json(GithubReposResponseSchema, "githubRepos"),
    /** host: clone on that server instead of this computer. */
    cloneGithubRepo: (repo: string, host?: string) => http.json(WorkspaceSchema, "cloneGithubRepo", { body: CloneGithubRepoRequestSchema.parse({ repo, ...(host ? { host } : {}) }) }),
    createProject: (body: CreateProjectRequest) => http.json(WorkspaceSchema, "createProject", { body: CreateProjectRequestSchema.parse(body) }),
    sshHosts: () => http.json(SshHostsResponseSchema, "sshHosts"),
    checkServer: (target: ServerTarget) => http.json(CheckServerResponseSchema, "checkServer", { body: ServerTargetSchema.parse(target) }),
    addServer: (body: AddServerRequest) => http.json(WorkspaceSchema, "addServer", { body: AddServerRequestSchema.parse(body) }),
    removeWorkspace: (workspaceId: string) => http.empty("removeWorkspace", id(workspaceId)),

    emailStatus: () => http.json(EmailStatusSchema, "emailStatus"),
    listSkills: (q: { agent?: AgentId; workspaceId?: string } = {}, signal?: AbortSignal) => http.json(AgentSkillsResponseSchema, "listSkills", { query: { ...q }, signal }),
    configureEmail: (body: ConfigureEmailRequest) => http.json(EmailStatusSchema, "configureEmail", { body: ConfigureEmailRequestSchema.parse(body) }),
    removeEmail: () => http.empty("removeEmail"),
    removeEmailAccount: (accountId: string) => http.json(EmailStatusSchema, "removeEmailAccount", id(accountId)),
    setDefaultEmailAccount: (accountId: string) => http.json(EmailStatusSchema, "setDefaultEmailAccount", id(accountId)),
    sendEmail: (draft: EmailDraft) => http.json(OutboxItemSchema, "sendEmail", { body: EmailDraftSchema.parse(draft) }),
    emailOutbox: () => http.json(z.array(OutboxItemSchema), "emailOutbox"),
    cancelEmail: (mailId: string) => http.json(OutboxItemSchema, "cancelEmail", id(mailId)),
    retryEmail: (mailId: string) => http.json(OutboxItemSchema, "retryEmail", id(mailId)),
    emailTemplates: () => http.json(z.array(EmailTemplateSchema), "emailTemplates"),
    createEmailTemplate: (body: SaveEmailTemplateRequest) => http.json(EmailTemplateSchema, "createEmailTemplate", { body: SaveEmailTemplateRequestSchema.parse(body) }),
    updateEmailTemplate: (templateId: string, body: SaveEmailTemplateRequest) =>
      http.json(EmailTemplateSchema, "updateEmailTemplate", { ...id(templateId), body: SaveEmailTemplateRequestSchema.parse(body) }),
    deleteEmailTemplate: (templateId: string) => http.empty("deleteEmailTemplate", id(templateId)),
    runSchedule: (scheduleId: string) => http.json(TaskSchema, "runSchedule", id(scheduleId)),

    speechStatus: (signal?: AbortSignal) => http.json(SpeechStatusSchema, "speechStatus", { signal }),
    setSpeechProvider: (provider: "whisper" | "parakeet" | "hex") => http.json(SpeechStatusSchema, "patchSpeechSettings", { body: { provider } }),
    /** Local speech-to-text on the computer: a 16 kHz mono WAV in, text out. */
    transcribe: (wav: Uint8Array<ArrayBuffer>, q: TranscriptionQuery = {}, signal?: AbortSignal) =>
      http.json(TranscriptionResultSchema, "transcribe", { query: { ...q }, raw: { data: wav, type: "audio/wav" }, signal }),

    /** Text-to-speech on the computer (Kokoro), or which provider the app should use instead. */
    ttsStatus: (signal?: AbortSignal) => http.json(TtsStatusSchema, "ttsStatus", { signal }),
    /** CPU, memory, disk and battery of the computer (the full-screen HUD). 404 on an older daemon. */
    systemStats: (signal?: AbortSignal) => http.json(SystemStatsSchema, "systemStats", { signal }),
    weather: (signal?: AbortSignal) => http.json(WeatherSchema, "weather", { signal }),
    /** One sentence (or a few) in, audio/wav out. Errors: 503 tts_unavailable, 422 tts_language_unsupported, 502 tts_failed. */
    synthesize: (req: TtsRequest, signal?: AbortSignal) => http.bytes("synthesize", { body: TtsRequestSchema.parse(req), signal, headers: { Accept: "audio/wav, application/problem+json" } }),

    ...databaseApi(http),

    /** Raw streaming response for GET /v1/events (consumed by features/live/stream.ts). */
    openEvents: (lastEventId: string | null, signal: AbortSignal) =>
      http.send("events", {
        signal,
        headers: { Accept: "text/event-stream", ...(lastEventId ? { [LAST_EVENT_ID_HEADER]: lastEventId } : {}) },
      }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
