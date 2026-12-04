/** Realistic sample content for the mock (fictional project data). */
export const reportMarkdown = `## Week 49 at a glance

Shipped the pairing flow and the live event stream. Two regressions found by the new e2e smoke test, both fixed the same day.

| Metric | This week | Last week |
| --- | ---: | ---: |
| Commits | 64 | 41 |
| PRs merged | 12 | 9 |
| Median review time | 3h 10m | 5h 45m |

### Decisions
- Phone reaches the computer through **tailscale serve** only; no public ports ([[decisions/connectivity]]).
- Approvals expire after 10 minutes and count as a deny.

### Next
1. Offline shell for the PWA.
2. Rate-limit \`POST /v1/pair\` per IP.
`;

export const commitsChart = {
  $schema: "https://vega.github.io/schema/vega-lite/v5.json",
  title: "Commits by area",
  height: 220,
  data: {
    values: [
      { area: "daemon", day: "Mon", commits: 6 }, { area: "daemon", day: "Tue", commits: 9 }, { area: "daemon", day: "Wed", commits: 4 },
      { area: "daemon", day: "Thu", commits: 7 }, { area: "daemon", day: "Fri", commits: 5 },
      { area: "app", day: "Mon", commits: 3 }, { area: "app", day: "Tue", commits: 5 }, { area: "app", day: "Wed", commits: 8 },
      { area: "app", day: "Thu", commits: 6 }, { area: "app", day: "Fri", commits: 4 },
      { area: "skill", day: "Mon", commits: 2 }, { area: "skill", day: "Tue", commits: 1 }, { area: "skill", day: "Wed", commits: 2 },
      { area: "skill", day: "Thu", commits: 1 }, { area: "skill", day: "Fri", commits: 1 },
    ],
  },
  mark: { type: "bar" },
  encoding: {
    x: { field: "day", type: "ordinal", sort: ["Mon", "Tue", "Wed", "Thu", "Fri"], title: null },
    y: { field: "commits", type: "quantitative", title: "Commits" },
    color: { field: "area", type: "nominal", title: "Area" },
    xOffset: { field: "area" },
  },
};

export const slowTests = {
  columns: ["Test", "Suite", "Duration (ms)", "Runs", "Flaky"],
  rows: [
    ["replays missed events after reconnect", "daemon/sse", 1840, 120, 0],
    ["pairs with a QR code", "app/e2e", 1625, 40, 1],
    ["denies an expired approval", "daemon/approvals", 1210, 120, 0],
    ["streams a long task", "app/e2e", 980.5, 40, 0],
    ["redacts secrets in tool input", "daemon/guard", 412, 120, 0],
    ["parses split CRLF frames", "app/sse", 3.2, 300, 0],
    ["renders a chart artifact", "app/artifacts", null, 0, null],
  ],
};

export const dashboardHtml = `<!doctype html><html><head><style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c1d21}
h1{font-size:18px;margin:0 0 12px}.k{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.c{border:1px solid #e3e4e8;border-radius:8px;padding:12px}.n{font-size:22px;font-weight:600;font-variant-numeric:tabular-nums}
</style></head><body><h1>Release 0.3 readiness</h1><div class="k">
<div class="c"><div>Open blockers</div><div class="n" id="b">2</div></div>
<div class="c"><div>Tests passing</div><div class="n">412/414</div></div>
<div class="c"><div>Bundle (gzip)</div><div class="n">150 kB</div></div></div>
<script>document.getElementById("b").title="computed in a sandboxed iframe"</script></body></html>`;

export const brainPages = {
  "decisions/connectivity": {
    title: "Connectivity: Tailscale only",
    type: "decision",
    markdown: `Phones reach the computer through **tailscale serve** (HTTPS on the tailnet) or 127.0.0.1 locally. No public ports, ever.\n\n- PWAs and the microphone need HTTPS, which tailscale serve provides.\n- Pairing uses a one-time QR code; the daemon stores only a SHA-256 of the device token.\n\nSee also [[projects/jarvis]] and [[people/design-review]].`,
  },
  "projects/jarvis": {
    title: "Jarvis",
    type: "project",
    markdown: `Phone app + daemon that drive a coding agent on your computer.\n\n## Current focus\n- Artifacts: reports, tables and charts the agent can show live.\n- Gestures and voice for hands-free control.\n\nDecisions: [[decisions/connectivity]].`,
  },
  "people/design-review": {
    title: "Design review notes",
    type: "note",
    markdown: `Keep the UI tool-like: one accent, crisp borders, motion only for state and feedback. Avoid marketing patterns on product surfaces.\n\nApplies to [[projects/jarvis]].`,
  },
  "digests/2026-12-03-sse-ios": {
    title: "Digest: SSE drops on iOS",
    type: "task-digest",
    markdown: `iOS suspends fetch streams in the background. The app now reconnects on visibilitychange with Last-Event-ID, so nothing is lost.\n\nFiles: \`features/live/stream.ts\`. Related: [[projects/jarvis]].`,
  },
} as const;
