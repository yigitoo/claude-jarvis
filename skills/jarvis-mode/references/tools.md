# Jarvis tools - exact names, arguments, conventions

Part of `jarvis-mode`. Source of truth: `apps/jarvis-daemon/src/mcp/jarvis-tools.ts` (tool names are a contract with this skill) and `packages/protocol/src/index.ts`. If the code and this page disagree, the code wins - and this page needs a fix.

The tools are served by the daemon's MCP server named `jarvis`: in-process for tasks the daemon runs, and over stdio by `jarvis mcp` for any MCP client. In Claude Code they appear as `mcp__jarvis__brain_search` etc. The daemon's risk classifier rates them low risk: they only touch `~/.jarvis` (brain, artifacts).

## brain_search

Keyword search across brain pages (projects, decisions, people, task digests). Returns ranked pages with excerpts.

```json
{ "query": "invoice reminders time zone", "limit": 5 }
```

- `query`: 1-500 chars. Use the project name, feature name and key nouns; run two or three short queries rather than one long one.
- `limit`: optional, bounded by the daemon's maximum.
- Result items: `slug`, `title`, `type`, `updatedAt`, `excerpt`.

## brain_get

Read one page in full with its backlinks.

```json
{ "slug": "projects/acme/decisions/2026-12-04-reminder-offsets" }
```

Returns the Markdown and `backlinks`. Missing page -> an error result `No brain page "<slug>"`.

## brain_put

Create or **replace** a page.

```json
{
  "slug": "projects/acme/decisions/2026-12-04-reminder-offsets",
  "title": "Reminder offsets are +3/+7/+14 days",
  "type": "decision",
  "body": "# Reminder offsets\n\nDecision: reminders at +3, +7, +14 days after due date, in the freelancer's time zone.\nWhy: matches user request; tested in [[projects/acme]] task digests.\nAlternatives: weekly reminders (rejected - too slow).\nSource: docs/superskill/prd/invoice-reminders.md (FR-2).\n"
}
```

- `body`: Markdown, 1 to 200,000 chars. Link pages with `[[slug]]`.
- `type`: free text up to 40 chars; use `project`, `decision`, `person`, `note`, `learning`. (`task-digest` pages are written by the daemon itself.)
- Replaces the whole page: `brain_get` first and merge when updating.

### Slug conventions

| Page | Slug |
|---|---|
| Project (created by the daemon per workspace) | `projects/<workspace-id>` |
| Decision | `projects/<workspace-id>/decisions/<yyyy-mm-dd>-<topic>` |
| Project facts | `projects/<workspace-id>/facts/<topic>` (stack, environments, conventions) |
| Person (only what the user shared) | `people/<name-or-role>` |
| Learning notes | `learning/<topic>` e.g. `learning/accounting/accruals`, `learning/rl/dqn` |
| Task digests | written by the daemon; do not create them |

Decision page body: decision, why, alternatives rejected, source (doc path), date. One decision per page; link the project page.

## brain_backlinks

```json
{ "slug": "projects/acme" }
```

Lists slugs of pages linking to it - a cheap way to see every decision and digest for a project.

## show_artifact

Show a live view on the user's phone and desktop.

```json
{
  "title": "Late payments by month",
  "kind": "chart",
  "content": {
    "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
    "data": { "values": [ {"month": "2026-10", "late": 0.43}, {"month": "2026-11", "late": 0.41} ] },
    "mark": "line",
    "encoding": {
      "x": { "field": "month", "type": "ordinal" },
      "y": { "field": "late", "type": "quantitative", "axis": { "format": "%" } }
    }
  },
  "placement": "focus"
}
```

| kind | content | Notes |
|---|---|---|
| `markdown` | string | Rendered and sanitized in the app |
| `table` | `{ "columns": [...], "rows": [[...], ...] }` | Cells are string, number or null; a JSON string is also accepted |
| `chart` | Vega-Lite v5 spec object | Data must be inline; any `url` key is rejected (no network from the app) |
| `html` | string, a full self-contained page | Served with a CSP of `default-src 'none'`, inline styles and scripts only, images only as `data:` URIs, in a sandboxed iframe: no network, no fetch, no external fonts |

- `title`: up to 200 chars.
- `placement`: `panel` (default) or `focus` (bring to front on all devices).
- `id`: pass the id from a previous call to publish a new version of the same artifact instead of a new one. The result returns `{ id, version, kind, title }`.
- Never put secrets or personal data the user did not provide into an artifact.

## set_timer, list_timers, cancel_timer

In-process tasks only (not `jarvis mcp`). A timer or reminder that fires on its own later: the user's phone and computer say and show the label.

```json
{ "seconds": 600, "label": "Çayı ocaktan al" }
```

- Returns at once with the timer id: reply right away. Never `sleep`, `&` or a background shell command to wait; the reply is held until every command the agent started has ended.
- 1 second to 24 hours. Timers live in the daemon's memory, so a restart drops them.

## jarvis CLI (when MCP is not wired)

```
jarvis brain search <query>
jarvis brain get <slug>
jarvis brain add <slug> [--title T] [--type T] [--file F]     (body from --file or stdin)
jarvis brain backlinks <slug>
jarvis mcp                                                     (stdio MCP server: brain + show_artifact)
```

The CLI touches `~/.jarvis`, outside the workspace: in a Jarvis task prefer the MCP tools, which are low risk; the CLI may trigger an approval card.
