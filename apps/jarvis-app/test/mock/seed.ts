import type { Approval, Artifact, Task } from "@superskill/protocol";
import { DAY, HOUR, iso, MIN, now } from "./clock.ts";
import { brainPages, commitsChart, dashboardHtml, reportMarkdown, slowTests } from "./content.ts";
import type { MockState } from "./state.ts";

export const DEV_TOKEN = "mock-device-token-0000000000000000000000";
export const PAIR_CODE = "K7Q4M2XP";
const WS = "ws_jarvis";

function task(s: MockState, id: string, p: Partial<Task> & Pick<Task, "prompt" | "title" | "status" | "mode">, ago: number): Task {
  const t: Task = {
    id, workspaceId: WS, createdAt: iso(ago), updatedAt: iso(Math.max(0, ago - 4 * MIN)), createdBy: "dev_phone",
    continueTaskId: null, result: null, error: null, usage: null, agent: "claude-code", ...p,
  };
  s.tasks.set(id, { task: t, events: [] });
  return t;
}

function seedHealthAndDevices(s: MockState) {
  s.health = {
    ok: true, name: "Studio Mac", version: "0.3.0", protocol: 1, claude: { available: true },
    agents: [
      { id: "claude-code", name: "Claude Code", available: true, supportsApprovals: true, supportsResume: true, isDefault: true },
      { id: "codex", name: "Codex", available: true, supportsApprovals: false, supportsResume: true, isDefault: false },
      { id: "gemini", name: "Gemini CLI", available: false, detail: "not signed in", supportsApprovals: false, supportsResume: false, isDefault: false },
    ],
    brain: { enabled: true, pages: Object.keys(brainPages).length },
  };
  s.workspaces = [
    { id: WS, name: "jarvis", path: "~/code/jarvis", hasSuperskill: true },
    { id: "ws_acme", name: "acme-web", path: "~/code/acme-web", hasSuperskill: false },
    { id: "ws_notes", name: "notes", path: "~/notes", hasSuperskill: false },
  ];
  s.devices.set("dev_phone", { id: "dev_phone", name: "iPhone", createdAt: iso(9 * DAY), lastSeenAt: iso(0), current: true, token: DEV_TOKEN });
  s.devices.set("dev_ipad", { id: "dev_ipad", name: "iPad", createdAt: iso(20 * DAY), lastSeenAt: iso(2 * DAY), current: false, token: "mock-ipad-token-000000000000000000000000" });
  s.pairCodes.add(PAIR_CODE);
}

function approval(taskId: string, id: string, p: Pick<Approval, "tool" | "summary" | "risk" | "input"> & Partial<Approval>, ago: number): Approval {
  return { id, taskId, createdAt: iso(ago), expiresAt: new Date(now() - ago + 10 * MIN).toISOString(), status: "pending", ...p };
}

function seedRunningTask(s: MockState) {
  const t = task(s, "t_rate", { prompt: "Add rate limiting to POST /v1/pair: 5 requests per minute per IP, with a test.", title: "Rate-limit the pair endpoint", status: "waiting_approval", mode: "build" }, 3 * MIN);
  const at = iso(2 * MIN);
  s.record({ type: "task.text", taskId: t.id, text: "I'll add a small in-memory limiter in front of the pair route and cover it with a test.\n\nFirst, checking how routes are wired." }, at);
  s.record({ type: "task.tool", taskId: t.id, toolUseId: "u1", tool: "Read", summary: "apps/jarvis-daemon/src/http/routes.ts" }, at);
  s.record({ type: "task.tool_result", taskId: t.id, toolUseId: "u1", ok: true, summary: "212 lines" }, at);
  s.record({ type: "task.tool", taskId: t.id, toolUseId: "u2", tool: "Grep", summary: "\"rateLimit\" in apps/jarvis-daemon" }, at);
  s.record({ type: "task.tool_result", taskId: t.id, toolUseId: "u2", ok: true, summary: "no matches" }, at);
  s.record({ type: "task.tool", taskId: t.id, toolUseId: "u3", tool: "Edit", summary: "apps/jarvis-daemon/src/http/pair.ts" }, at);
  s.record({ type: "task.tool_result", taskId: t.id, toolUseId: "u3", ok: true, summary: "+18 −2" }, at);
  s.record({ type: "task.text", taskId: t.id, text: "The limiter is in. Running the daemon tests needs a new dev dependency, so I'm asking first." }, at);
  const a1 = approval(t.id, "ap_install", { tool: "Bash", summary: "Run: npm install -D @types/node@22", risk: "medium", reason: "Changes package.json and the lockfile", input: { command: "npm install -D @types/node@22", cwd: "apps/jarvis-daemon" } }, MIN);
  const a2 = approval(t.id, "ap_push", { tool: "Bash", summary: "Run: git push --force origin main", risk: "high", reason: "Force-push rewrites shared history", input: { command: "git push --force origin main" } }, 20_000);
  for (const a of [a1, a2]) {
    s.approvals.set(a.id, a);
    s.record({ type: "approval.requested", approval: a }, a.createdAt);
  }
}

function seedFinishedTasks(s: MockState) {
  const r = task(s, "t_report", { prompt: "Make me a report of this week's engineering work: commits by area, slowest tests, and a release readiness view.", title: "Weekly engineering report", status: "succeeded", mode: "build",
    result: "Report is ready: a summary, a commits-by-area chart, the slowest tests, and a release readiness dashboard. Commits are up 56% on last week.", usage: { inputTokens: 48_210, outputTokens: 3_904, costUsd: 0.42, durationMs: 96_400 } }, 2 * HOUR);
  const at = iso(2 * HOUR - MIN);
  s.record({ type: "task.text", taskId: r.id, text: "Collecting the week's history and test timings." }, at);
  s.record({ type: "task.tool", taskId: r.id, toolUseId: "r1", tool: "Bash", summary: "git log --since=7.days --numstat" }, at);
  s.record({ type: "task.tool_result", taskId: r.id, toolUseId: "r1", ok: true, summary: "64 commits" }, at);
  s.record({ type: "task.tool", taskId: r.id, toolUseId: "r2", tool: "Bash", summary: "npx vitest run --reporter=json" }, at);
  s.record({ type: "task.tool_result", taskId: r.id, toolUseId: "r2", ok: true, summary: "412 passed, 2 skipped" }, at);
  seedArtifacts(s, r.id, at);
  s.record({ type: "task.text", taskId: r.id, text: "Report is ready: a summary, a commits-by-area chart, the slowest tests, and a release readiness dashboard. Commits are up 56% on last week." }, at);

  task(s, "t_offline", { prompt: "Plan offline mode for the PWA. What should work without the computer?", title: "Plan offline mode for the PWA", status: "succeeded", mode: "plan",
    result: "Wrote `docs/superskill/prd/offline-mode.md`: app shell and last-seen tasks offline; composing queues locally and sends on reconnect.", usage: { inputTokens: 21_400, outputTokens: 2_210, costUsd: 0.18, durationMs: 41_000 } }, 5 * HOUR);
  task(s, "t_sse", { prompt: "Why does the SSE stream drop on iOS after 30 seconds in the background?", title: "Why the SSE stream drops on iOS", status: "succeeded", mode: "ask",
    result: "iOS suspends network activity for backgrounded web apps, so the fetch stream ends. Reconnect on `visibilitychange` with `Last-Event-ID`; the daemon replays what you missed.", usage: { inputTokens: 9_800, outputTokens: 640, costUsd: 0.04, durationMs: 12_300 } }, DAY);
  task(s, "t_vitest", { prompt: "Upgrade vitest to v4 across the monorepo.", title: "Upgrade vitest to v4", status: "failed", mode: "build",
    error: "Typecheck failed after the upgrade: 3 errors in apps/jarvis-daemon/test/sse.test.ts (vi.useFakeTimers options changed).", usage: { inputTokens: 30_100, outputTokens: 1_800, costUsd: 0.21, durationMs: 77_000 } }, 2 * DAY);
  task(s, "t_icons", { prompt: "Which icon set does the app use?", title: "Which icon set does the app use", status: "cancelled", mode: "ask" }, 3 * DAY);
}

function seedArtifacts(s: MockState, taskId: string, at: string) {
  const make = (id: string, title: string, kind: Artifact["kind"], version: number, pinned: boolean): Artifact => ({
    id, taskId, workspaceId: WS, title, kind, version, createdAt: iso(2 * HOUR), updatedAt: at, placement: "panel", pinned,
  });
  const list: Array<[Artifact, unknown, string?]> = [
    [make("ar_report", "Week 49 engineering report", "markdown", 3, true), reportMarkdown],
    [make("ar_commits", "Commits by area", "chart", 2, false), commitsChart],
    [make("ar_tests", "Slowest tests", "table", 1, false), slowTests],
    [make("ar_release", "Release 0.3 readiness", "html", 1, false), null, dashboardHtml],
  ];
  for (const [artifact, content, html] of list) {
    s.artifacts.set(artifact.id, { artifact, content, html });
    s.record({ type: "artifact.updated", artifact }, at);
  }
}

function seedActionsAndGestures(s: MockState) {
  s.actions = [
    { id: "act_spotify", name: "Spotify", kind: "open-app", target: "Spotify", phrases: ["spotify'i aç", "open spotify"], confirm: false },
    { id: "act_repo", name: "Open the repo", kind: "open-path", target: "~/code/jarvis", phrases: ["open the repo", "repoyu aç"], confirm: false },
    { id: "act_standup", name: "Standup report", kind: "task", target: "Summarize yesterday's commits and open PRs", phrases: ["standup report", "günlük rapor"], confirm: false },
    { id: "act_pause", name: "Play / pause", kind: "media", target: "play-pause", phrases: ["pause", "durdur"], confirm: false },
    { id: "act_dash", name: "Grafana", kind: "open-url", target: "https://grafana.local/d/jarvis", phrases: ["open dashboards"], confirm: false },
    { id: "act_deploy", name: "Deploy preview", kind: "task", target: "Build and deploy a preview of main", phrases: ["deploy preview"], confirm: true },
  ];
  s.gestures = [
    { gesture: "Open_Palm", actionId: "act_pause", holdMs: 600 },
    { gesture: "Thumb_Up", actionId: "act_standup", holdMs: 1000 },
    { gesture: "Victory", actionId: "act_spotify", holdMs: 600 },
  ];
}

export function seed(s: MockState): void {
  seedHealthAndDevices(s);
  seedFinishedTasks(s);
  seedRunningTask(s);
  seedActionsAndGestures(s);
}
