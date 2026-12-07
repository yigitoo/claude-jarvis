# Jarvis "feels finished" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the top items from the audit: a smaller, compressed first load, a daemon that does not crash-loop, a first run that is not a dead end, and docs that match the app.

**Architecture:** Daemon-side compression and port standby in `apps/jarvis-daemon`; lazy CodeMirror, a route loader and zero-project actions in `apps/jarvis-app`; docs in `docs/jarvis` and the READMEs. No protocol change.

**Tech Stack:** Node 26, Hono, node:zlib, React 19, Vite, Vitest.

**Spec:** `docs/jarvis/audit-2026-12-07.md`

## Global Constraints

- No new npm dependencies (node:zlib only).
- `packages/protocol` untouched.
- No security test loosened; static file path checks in `static.ts` stay as they are.
- Skill files plain ASCII; Conventional Commits; commit only when the user asks.
- Done = `npm run typecheck && npm test && npm run build`, `node scripts/check-links.mjs`, `node scripts/check-skills.mjs` all pass.

## Review Focus

1. A client that sends no `Accept-Encoding` (curl, some WebViews) must get the plain bytes with a correct `Content-Length`.
2. Images, wasm and `.task` model files must not be recompressed (already compressed, CPU waste).
3. `index.html` and `sw.js` keep `no-cache` when compressed; `Vary: Accept-Encoding` on every compressible response so Tailscale/browser caches do not mix encodings.
4. Port held by something that is not Jarvis: keep the old behaviour (exit 1), do not wait forever.
5. Zero projects on the hub as a non-admin user: the "New project" button must call the same route the composer uses, and show its error if the hub refuses.

---

### Task 1: Compressed static files (daemon)

**Files:** Modify `apps/jarvis-daemon/src/http/static.ts`; Test `apps/jarvis-daemon/test/static.test.ts` (create or extend).

**Interfaces:** Produces `pickEncoding(acceptEncoding: string | undefined): "br" | "gzip" | null` (exported for tests).

- [ ] Write failing tests: (a) `Accept-Encoding: br, gzip` on a `.js` asset -> `Content-Encoding: br`, body decompresses (`brotliDecompressSync`) to the file, `Vary: Accept-Encoding`, cache header unchanged (`immutable` under `/assets/`); (b) `gzip` only -> gzip; (c) none -> plain bytes, no `Content-Encoding`; (d) `.png` with `br` -> no `Content-Encoding`; (e) `index.html` with `br` -> br and `no-cache`; (f) files under 1 KB are sent plain.
- [ ] Run `npx vitest run test/static.test.ts -w`; expect FAIL.
- [ ] Implement: compressible = html, js, mjs, css, json, svg, webmanifest, txt (wasm and images stay plain); compress with `brotliCompressSync` (quality 5 for html, 11 for hashed assets) or `gzipSync`; cache results in a `Map` keyed by `path + mtimeMs + encoding` (bounded, e.g. 200 entries) so each file is compressed once per daemon run.
- [ ] Run the tests; expect PASS. Run the whole daemon suite.

### Task 2: CodeMirror out of the main chunk, with a size budget (app)

**Files:** Modify `apps/jarvis-app/src/features/code/components/FileDialog.tsx`, `apps/jarvis-app/package.json` (`build` script), `apps/jarvis-app/vite.config.ts` (warning limit back to 600 kB is not needed; leave). Create `apps/jarvis-app/scripts/check-bundle.mjs` and `apps/jarvis-app/scripts/check-bundle.test.mjs`.

**Interfaces:** `FileDialogHost` keeps its name and export; the dialog body moves to `FileDialogBody.tsx` and loads with `React.lazy`. `checkBundle(distDir: string, budget: { mainKb: number; forbidden: string[] }): string[]` returns problems (empty = ok).

- [ ] Write failing test for `checkBundle` on a temp dir: an `index-x.js` over budget, or containing `EditorView`, is reported; a small clean one passes.
- [ ] Run `node --test apps/jarvis-app/scripts/check-bundle.test.mjs`; expect FAIL.
- [ ] Implement `checkBundle` and a CLI entry; wire `build` to `tsc --noEmit && vite build && node scripts/check-bundle.mjs` with budget main <= 1,100 kB raw, forbidden `["EditorView", "codemirror-vim"]`.
- [ ] Build now; expect the check to FAIL (EditorView present, 1,517 kB).
- [ ] Split `FileDialog.tsx`: the host reads `fileDialog.use()` (no CodeMirror import) and renders `<Suspense fallback={<dialog loader/>}><FileDialogBody .../></Suspense>`; the existing FileDialog test (if any) still passes.
- [ ] Build; expect the check to PASS. Record the new main-chunk size.

### Task 3: Route loader instead of a blank screen (app)

**Files:** Modify `apps/jarvis-app/src/app/Routes.tsx`; Create `apps/jarvis-app/src/app/RouteLoader.tsx`; Test `apps/jarvis-app/src/app/RouteLoader.test.tsx`.

- [ ] Failing test: rendering `<Suspense fallback={<RouteLoader />}>` around a never-resolving lazy shows `role="status"` with accessible name "Loading".
- [ ] Implement `RouteLoader()` with the shared `Loader`, shown after 150 ms (no flash on fast loads; test uses fake timers), and use it as the `Suspense` fallback in `Routes.tsx`.
- [ ] Tests pass.

### Task 4: Port standby instead of a crash loop, and timestamps in the log (daemon)

**Files:** Modify `apps/jarvis-daemon/src/daemon/server.ts`, the `start` command in `apps/jarvis-daemon/src/cli/`; Create `apps/jarvis-daemon/src/daemon/standby.ts`, `apps/jarvis-daemon/src/util/log-time.ts`; Tests `apps/jarvis-daemon/test/standby.test.ts`, `apps/jarvis-daemon/test/log-time.test.ts`.

**Interfaces:** `isJarvisAt(port: number, fetchImpl?): Promise<boolean>` (GET `http://127.0.0.1:<port>/v1/health`, 1 s timeout, true only when the body identifies Jarvis); `waitForPortFree(port, opts: { intervalMs: number; isFree: () => Promise<boolean> }): Promise<void>`; `stampLines(text: string, now: Date): string` prefixes each non-empty line with the ISO time.

- [ ] Failing tests: `isJarvisAt` true against a stub server answering like `/v1/health`, false for a stub returning other JSON, false on connection refused; `waitForPortFree` resolves after `isFree` turns true (fake timers); `stampLines` prefixes each line once.
- [ ] Implement. In `startDaemon`: on `EADDRINUSE` from `listen`, if `isJarvisAt(port)` log once "Another Jarvis is already running on port N. Waiting to take over when it stops." then `waitForPortFree` (5 s) and `listen` again; otherwise rethrow (exit 1 as today).
- [ ] In `jarvis start` only, when stdout is not a TTY, wrap `console.log`/`console.error` with `stampLines`.
- [ ] Daemon suite passes. Manual check: start a second daemon on a temp `JARVIS_HOME` and the same port; it logs one line and takes over when the first is killed.

### Task 5: First run with no projects (app)

**Files:** Modify `apps/jarvis-app/src/features/home/components/HomeComposer.tsx`, `apps/jarvis-app/src/features/home/components/HomeScreen.tsx` (starters), `apps/jarvis-app/src/features/projects/components/ProjectsScreen.tsx`, `apps/jarvis-app/src/features/approvals/components/ApprovalsSheet.tsx`; Tests next to each (`*.test.tsx`).

- [ ] Failing tests: with an empty workspace list, Home shows a "New project" button that opens the `NewProjectSheet` dialog, and the notice text names `jarvis workspace add <folder>` for an existing folder; Starters are not rendered; Projects empty state has the same button; the empty approvals sheet says Jarvis asks here before risky steps and that unanswered requests are denied after 10 minutes.
- [ ] Implement with the existing `NewProjectSheet` (no host: this computer / the hub). Copy: "Projects are the folders Jarvis may work in. Start a new one here, or allow an existing folder on the computer with `jarvis workspace add <folder>`."
- [ ] Tests pass. Check in the browser pane at 375 px with a temp daemon that has no workspaces.

### Task 6: Docs match the app

**Files:** Modify `README.md`, `docs/jarvis/getting-started.md`, `apps/jarvis-app/README.md`, `apps/jarvis-daemon/README.md`.

- [ ] getting-started: a "What's in the app" list (Projects, Library, Code, Databases and Passwords, Email, Issues, Schedules, HUD, Settings > Agents model and effort) and a "Troubleshooting" section (pairing fails, phone can't reach the computer, mic needs HTTPS, no projects, approvals expire, port already in use). Replace `/docs/...` site links with repo-relative links where a file exists, otherwise drop them.
- [ ] app README: update the code layout list and the `/brain` line. Daemon README: workspaces can also be created from the app.
- [ ] `node scripts/check-links.mjs` passes.

### Task 7: Verify and report

- [ ] `npm run typecheck && npm test && npm run build`, `node scripts/check-links.mjs`, `node scripts/check-skills.mjs`.
- [ ] Re-measure: main chunk raw/gzip, bytes over the wire with `Accept-Encoding: br` (needs a local daemon restart, asked first), FCP; add an "After" column to the audit.
- [ ] Code review of the branch (superpowers:requesting-code-review) before reporting.
