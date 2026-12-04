# Study: open-playgrounds and ui-taste compared with Jarvis

Refs: `OP` = /tmp/claude-0/s/838893576904/scratchpad/ref/open-playgrounds, `UT` = /tmp/claude-0/s/838893576904/scratchpad/ref/ui-taste, `JA` = /home/user/superskill/apps/jarvis-app/src. Line numbers are from the working tree on 2026-12-04. The redesign is mid-flight and the tree changed while I read it (a `wip` commit landed during the study).

## TL;DR

- open-playgrounds feels crafted because it is **dense with the user's real state, uses a tight type scale with odd half-pixel steps and in-between weights, and has one bespoke identity system (the per-world fluid orbs) that also carries information.** Its copy is specific to the product. It does not feel crafted because it avoided "slop tells": it uses a purple accent, glass, blurred colour washes and the sparkles icon. Our own slop scanner scores it **26 ("slop")**.
- Our app scores **0 ("clean")** on the same scanner and still looks generic. The home screen is a ChatGPT-mobile template: hamburger, centred title, "Good evening", a pill composer and a pill tab bar. Swap "Jarvis" for any assistant brand and nothing changes. That fails anti-slop self-test question 1, which our scanner cannot see.
- Our ui-taste is a strict superset of yigitoo/ui-taste. 22 of the 25 shared files are byte-identical, and we added anti-slop.md, design-system.md and slop-scan.mjs. It does not regress on content. **It regresses on direction**: it teaches agents to remove tells and add ceremony, not to add craft. That pushed our app toward safe, empty beige-and-orange minimalism.
- Biggest architecture lesson: Playgrounds makes **every tool a first-class writer to one shared store, signed by name, with live updates in the open app.** Jarvis only knows about tasks it launched itself. Its brain is written by the CLI and MCP with no author and no live event. Its desktop shell cannot start its own daemon.

---

## 1. What makes open-playgrounds feel crafted

### 1.1 Typography (OP/src/styles.css)
- **One 8-step scale, named by role, with half-pixel values** (`styles.css:22-30`): `--fs-1 11px` (badge), `--fs-2 12.5px` (meta), `--fs-3 13.5px` (button), `--fs-4 14.5px` (body), `--fs-5 16px` (section title), `--fs-6 20px`, `--fs-7 26px` (mobile page title), `--fs-8 32px` (page title). The 12.5/13.5/14.5 steps are what make it read as tuned rather than Tailwind-default (12/14/16).
- **Geist + Geist Mono**, loaded in `OP/index.html:9`, with `font-feature-settings: "ss01", "cv11"` and global `letter-spacing: -0.006em` (`styles.css:52`). Mono is used only for times and clocks: the 52px time column in `.tnrow` (`:1316`), the 24h ruler labels `00 06 12 18 24` (`Today.tsx:268`), and the `00:00` big clock (`.bigclock`, `:670`, 56px, -0.04em, tabular-nums).
- **In-between weights.** Body 400, UI 520-560, selected nav 620, section headings 680, the H1 600 at -0.04em (`:139`, `:144`, `.pageitem.on`, `.railitem.ishome .name 680/-0.035em`). Weight carries the hierarchy, so colour does not have to.
- `tabular-nums` on every number: counts, KPIs, durations and timers (about 15 rules).
- Weakness: weights drifted to 15 distinct values (450-800) and radii to 10 values (5-18px). The system is tight in intent and loose at the edges.

### 1.2 Colour and surface
- Tokens are at `styles.css:1-48`. Neutrals: `--bg #f4f5f7`, `--panel #fff`, `--ink #0d1117`, `--ink-2 #464d5a`, `--ink-3 #6b7280`, `--line #e4e7ec`, `--hover #eef0f4`. **One brand accent, `--accent #5b3df0`**. **A separate AI hue, `--ai #0891b2`**, so machine-originated things read differently from yours. States are `--danger #e5484d` and `--over #d97706`. Dark mode is a real re-tune (`:33-48`), not an inversion.
- **Colour carries data.** Each World has its own colour `--w`. The orb, badge tint (`color-mix(--w 18%, --hover)`), tag dot (7px), quick-add plus and the whole background wash re-tint to the selected world (`.wash.is-world`, `:128`, oklch relative colours). The world colours also appear as segments in the 24h day bar (screenshot `docs/focus.png`). The decoration is the information.
- **Surface language is consistent.** Floating panels use a 1px `--line` border, 16-18px radius and a two-layer shadow `0 1px 2px rgb(0 0 0/.03), 0 10px 30px -14px rgb(0 0 0/.14)` (`.topbar`/`.rail`, `:71-72`). Cards use radius 16, padding `16px 12px 12px`, and an almost invisible shadow (`.card`, `:150`). Buttons are 34px high with radius 10 and a tonal fill `color-mix(ink 7%, panel)` (`.btn`, `:155`). Primary is **ink, not accent** (`.btn.primary`). The accent is reserved for counts and selection.
- The signature: a grain-noise SVG plus three slowly drifting radial colour fields behind 95%-opaque panels (`--surface rgb(255 255 255/.95)`, `:20`). Legibility is protected because the panels are almost solid. Reduced motion is respected (`:136`). It is one atmospheric effect, applied once, globally.

### 1.3 Density and information architecture
- **The home H1 is information, not a greeting.** It reads "Wednesday, Nov 18". Under it sits a 24h ruler with coloured blocks and a "now" needle, and a "3 in the notebook · Open →" chip (focus.png).
- **Groups are by who does the work**: "Waiting for you" / "Your day" / "Rou's tasks" / "Tomorrow · awaiting your approval" (`Today.tsx:330-334`). Each group is its own frame and **every header carries a count** ("Your day 3", "Coming up 2", "Late · 1"). Rows are a strict 3-column grid: `52px time | title + world › project | right-aligned status` (`.tnrow`, `:1316`), with status in words: "Time is up", "Due today", "Awaiting your approval", "Couldn't prepare".
- **A stats strip closes the card**: "3 open · 2 done · 4 h 15 min planned · 2 h 50 min focused".
- Desktop uses the full 1440px: a floating top bar of worlds with counts, a 208px rail, a two-column card grid (focus.png), and a toast with an action ("Deadline today: Pay electricity bill [Show]").
- Breadcrumbs everywhere ("Work › Website redesign") show where a thing lives without opening it.

### 1.4 Interaction details
- Optimistic writes with an ordered queue, retry with backoff, idempotent re-send and a 409 merge that re-applies pending edits on top of a newer file (`OP/src/store.ts:6-120`). Undo and redo keep 60 steps (`store.ts:111-140`). Deletes go to the Trash for 30 days, and there is a daily backup.
- Quick add parses plain text: `Call the bank tomorrow 14:00 30m @home #paperwork` (README).
- ⌘K or `/` search, with a keyboard hint `⌘K` in the search field (focus.png). The notebook composer hint reads "Enter adds · Shift+Enter new line".
- Drag to reorder world tabs (`.witem.is-lifted`, `:69`), drag tasks onto hours, and "Move all to today" on the Late group.
- Hover-only tools fall back to always visible on touch (`@media (hover: none)`, `:241`, `:748`, `:776`).

### 1.5 Copy voice
- AGENTS.md sets the rule: "UI copy is English, short, sentence case, plain verbs."
- Page subtitles state the contract. Notebook: "Write what comes to mind, then turn it into a task." Posts: "Every post your automations make and every one you add by hand. **Nothing is shared until you approve it.**" (`Studio.tsx:121`). Incoming: "Nothing gets a reply." (`Incoming.tsx:29`).
- Empty states name the next physical action:
  - "Nothing for today yet. Type one below or drag one here from Projects." (`Today.tsx:176`)
  - "No hours planned today. Drag a task from the list below onto an hour." (`:338`)
  - "Nothing for Rou today. Open a task and pick Rou in the Who row." (`:181`)
  - "Notes you archive or turn into tasks stay here." (`Inbox.tsx:82`)
- The timer says "No time limit. Save when you finish." and "Press ▶ on a task in the list below."
- Flaws: a Turkish leftover, "`${dur} sonra`" (`Today.tsx:303`); Turkish section comments in CSS ("Kabuk", "Ortak", `:60`, `:138`); Turkish test names (`tests/clarity.test.ts`).

### 1.6 Why it beats the slop rules
It breaks rules ours enforces: a purple accent, backdrop-blur, blobs, and `Sparkles` used 12 times (`Today.tsx:182`, `Studio.tsx:644`). It still reads as designed because each effect is **owned**: the orbs are the world identity, the wash shows which world you are in, and blur sits only on the two chrome panels. There is also so much real, specific content that the chrome never dominates. **Craft is presence of specific decisions, not absence of tells.**

---

## 2. Our app against Playgrounds and the ui-taste rules

Screenshots viewed: `docs/jarvis/screenshots/app-phone-home-dark.png`, `app-phone-home-calm-dark.png`, `app-voice-pill-phone-light.png`, `desktop-onboarding-dark.png`. Most desktop and phone screenshots for other screens are deleted in the working tree (`git status`), so the desktop critique comes from code.

What is good and should be kept:
- The Ember token file is disciplined (`JA/styles.css:18-164`): OKLCH, `light-dark()`, AA-tuned `--signal-text`, and a named elevation language.
- The **voice pill dot-matrix** (`app-voice-pill-phone-light.png`) is a real signature, our equivalent of Playgrounds' orbs.
- The approval card has a real risk tag, a tool name, a countdown and the reason ("Force-push rewrites shared history").

Where it looks generic:

| # | Where | Problem | Rule broken |
|---|---|---|---|
| 1 | `features/home/components/HomeScreen.tsx:35-61`, `Greeting.tsx:24-31`, `home/greeting.ts` | The home screen is a chat-app template: menu, centred device name, a 40px "Good evening" display, "Ask anything, or tap the waveform and talk.", a pill composer and a pill tab bar. Nothing on it is about *this* user's agents or repos. Playgrounds' H1 is the date plus a day ruler plus counts. | anti-slop self-test Q1 (swap the logo), 3.7 dashboard filler, "copy could only belong to this product" |
| 2 | `HomeScreen.tsx:47` `max-w-[600px]`, `:57` `max-w-[640px]` | On desktop (sidebar 288/304px, `app/Shell.tsx:44`) home is a single 600px column in a 1440px window. No second column for running tasks, approvals, artifacts or brain activity. Playgrounds uses a 2-column card grid. | density mode for a Tool surface (design-system.md section 5 and direction A) |
| 3 | `shared/ui/MicroLabel.tsx:9-12` and `styles.css:216-223` (`micro-label`: 11px mono, uppercase, 0.12em, `--fg-subtle`), used 23 times | "NEEDS YOU", "QUICK ACTIONS", "RECENTS": uppercase tracked mono kickers above every section, the 2025-26 "instrument/Nothing" trope. Low contrast and no counts. Playgrounds uses sentence-case `--fs-3`/600 headers **with a count** ("Your day 3"). | anti-slop 3.5 (uppercase tracked kicker above every section). The scanner misses it because it lives in a utility class |
| 4 | `HomeScreen.tsx:15-21,32` with `ActiveTasks.tsx:11,20` | Contradictory copy. In `app-phone-home-calm-dark.png` the subtitle says "One task is running." and the only row says "Needs approval" in signal orange. `running` counts `waiting_approval` via `isActive`, but `approvals` comes from the approval cache. | copy specificity / states |
| 5 | `ActiveTasks.tsx:19-20` | The title truncates to "Rate-limit the pair e..." on phone while the status word takes about 35% of the width. Playgrounds puts the title on line 1 and the meta on line 2 (`.tnrow` grid). Also, no agent, workspace or elapsed time. | hierarchy |
| 6 | `Suggestions.tsx:21-24`, `actions/components/ActionRow.tsx:26` | "Quick actions" repeats the name as the phrase ("Open the repo" / "open the repo"). It mixes languages ("Spotify" / "spotify'i aç"). A third of the home screen is spent on three shortcuts. | dashboard filler |
| 7 | `shared/ui/Button.tsx:39` (`rounded-full` on every button) and 34 `rounded-full` uses in total; `composer/components/Composer.tsx:90` `rounded-[28px]`/`pointer-fine:rounded-[24px]`; `tasks/components/PromptBubble.tsx:26` `rounded-[22px]` | Pill on everything, plus three off-token radii outside the `--radius-*` scale (`styles.css:152-156` declares 6/10/18/24). | anti-slop 1.5 bubbly radius, 1.12 inconsistent radii |
| 8 | `approvals/components/ApprovalDecisions.tsx:14-20` with `Button.tsx:10` | On a **High risk `git push --force origin main`** card, **Allow is the loudest element on screen** (solid ember, 44px). Deny is a muted tonal pill. The risk tag says danger but the layout says "press Allow". High risk should make Deny the default, use a neutral Allow, and require hold-to-confirm. `Button.tsx:8` still says "primary is the solid ivory/graphite pill", which is stale. | hierarchy matches intent; colour restraint (the accent marks *the* safe action) |
| 9 | `styles.css:51-53` `--primary: var(--ember-400)` on New chat (`app/NavPanel.tsx:115`), Allow, the voice button and the send button | The accent marks four different things on one screen (home-dark screenshot: Allow plus the voice button both solid orange). Playgrounds keeps primary = ink and accent = counts/selection. | 60/30/10, "accent marks only the key action" |
| 10 | `app/NavPanel.tsx:111-128` | The sidebar is ChatGPT's: "New chat" pill, places, "Recents". Not one live number: no running count, approvals count, or per-place badges. Playgrounds' rail has counts on Focus and Notebook and on each world tab. | IA |
| 11 | `tasks/components/TaskRow.tsx:19-25` | History rows show only the title and age. No agent (Claude Code / Codex), no source (phone/voice/CLI), no outcome (files changed, artifact). Playgrounds signs every item ("AI tool · Claude Code" in `docs/notebook.png`). | copy/content specificity |
| 12 | `brain/components/BrainScreen.tsx:35` | The Brain landing is an empty state, "Search shared memory", even when `brain.pages > 0`. It should list recent pages, the latest digests and who wrote them. Playgrounds never shows an empty page when it has data. | empty states only when actually empty |
| 13 | `brain/components/BrainScreen.tsx:29` | **Broken copy**: "Turn it on with `jarvis brain enable`". That command does not exist (`apps/jarvis-daemon/src/cli/commands/brain.ts:6` usage is search/get/add/backlinks). `brain.enabled` is not settable via `jarvis config set` either (`cli/commands/config.ts:4`). | errors say what to do, correctly |
| 14 | `app/BottomNav.tsx:96-105` | A floating pill tab bar with 11px labels (`text-micro`), the iOS-26 cliché. Four places, but "Chat" is just home. | template skeleton |
| 15 | `apps/jarvis-desktop/ui/styles.css:2-3,19,40` (`--accent: #2f6fd0`/`#4b8be6`), `apps/jarvis-desktop/assets/icon.svg` (`#5b95e6` dot), screenshot `desktop-onboarding-dark.png` | The Mac shell's first screen is in the **old blue brand**, generic macOS grouped rows, and a blue "Check again" button. The comment says "the same signal blue as the Jarvis app", which is false since Ember. The first thing a Mac user sees contradicts the product. | brand coherence |
| 16 | `desktop-onboarding-dark.png` copy | "From a clone of the Jarvis repository, run `npm install` and put `jarvis` on your PATH." Playgrounds' desktop app needs no Node install (`OP/browser/main.mjs:637`). The copy is honest but exposes an architecture gap (section 3). | |
| 17 | `apps/jarvis-app/package.json` (`@fontsource-variable/geist`, `geist-mono`) vs `styles.css:104-107` (system fonts only) | Dead font dependencies. Decide: Geist as in Playgrounds (gives `ss01`/`cv11` and a defined voice on non-Apple devices) or drop the packages. | |
| 18 | `ScreenHeader.tsx:51` `text-base font-semibold` H1 | The page title is 17px on phone and 20px on desktop, about the same as the approval summary (`ApprovalCard.tsx:33` `text-lg`). There is no page-level anchor like Playgrounds' 32px/-0.04em H1 with a subline. | hierarchy |
| 19 | `ProjectsScreen.tsx:55-64` | Projects is a search field plus a list of folders. No per-project running/needs-you counts, last agent, or recent artifact. Compare Playgrounds Projects: tasks, board, notes the assistant reads, and automations. | density |
| 20 | `home/components/Suggestions.tsx:28` | A `/` kbd glyph sized like an icon, with "All commands". Fine, but desktop never shows `⌘K` the way Playgrounds' search field does. | discoverability |

Scored against the ui-taste critique table (my scores from the screenshots):

| Dimension | Score | Evidence |
|---|---|---|
| Hierarchy | 3 | High-risk card makes Allow primary; page H1 is weak |
| Typography | 3 | Clean scale, but mono kickers and system-only font |
| Spacing | 4 | Consistent |
| Colour | 3 | One accent used for four roles |
| Motion | 4 | Restrained, purposeful pill |
| Copy | 2 | Greeting, a contradiction, a broken command, mixed language |
| Accessibility | 4 | |
| Polish & states | 3 | Brain empty while full; desktop onboarding off-brand |

By the skill's own rule, everything below 4 must be fixed.

---

## 3. Architecture ideas for Jarvis

### 3.1 One shared store that tools write to (Playgrounds: `OP/server/store.mjs`)
- A single `playground.json`. `read()` gives `{state, rev}`, where `rev = mtimeNs-size` (`store.mjs:45`). Writes are atomic (tmp + rename) with a daily backup (`:50-59`). `update(fn)` is read-modify-write with up to 4 retries if the file changed meanwhile (`:63-68`).
- **CLI, server and app share the same module.** `scripts/pg.mjs` imports `read, update` from `server/store.mjs`, and shared rules live once in `shared/*.mjs` (AGENTS.md: "A rule that both need goes there, once").
- Jarvis today:
  - Tasks are one JSON file per task (`apps/jarvis-daemon/src/tasks/task-store.ts:34`) and are only created by the daemon's own runner.
  - The brain is Markdown under `~/.jarvis/brain` (`brain/brain-store.ts`), written by the daemon digest, `jarvis brain add` (`cli/commands/brain.ts:27-31`) and MCP `brain_put` (`mcp/jarvis-tools.ts`).
  - **No file watching anywhere in the daemon** (`grep fs.watch` finds nothing). A `jarvis brain add` or an MCP write from Claude Code in a terminal never reaches the open app.
- Take: an **activity/inbox store** (`~/.jarvis/inbox.json` or `notes/`) plus `fs.watch` on brainDir and the inbox, which publishes onto the existing `EventBus` (`events/bus.ts`). New protocol events are additive, which fits the frozen-protocol rule: `brain.page_changed {slug, by}` and `inbox.item_added {id, by}`.

### 3.2 Live updates signed by tool
- Playgrounds: `fs.watch(DATA_DIR)` debounced 60ms pushes `data: <rev>` over SSE (`store.mjs:119-133`). The client reloads unless it is mid-save, and replays its pending changes on top (`OP/src/store.ts:31-37`, `:88-96`). Every task has `by: string` (`src/types.ts:53`). `pg add/in --by "Claude Code"` is mandatory per AGENTS.md ("Sign your writes"). The UI shows "AI tool · Claude Code" on notebook cards (`Inbox.tsx:280`, `docs/notebook.png`).
- Take: add `by`/`author` to brain frontmatter (`PutPageInput.meta` already exists, `brain-store.ts:25-31`), to `jarvis brain add --by`, to MCP `brain_put` (default from the MCP client name in `initialize`), and to tasks (`task.source` plus `task.agent`). Then render it in `TaskRow`, Brain lists and a new home "Activity" feed: "Codex wrote decisions/auth-refresh · 2m".
- Also take **`pg propose`** (`OP/scripts/pg.mjs:23`): an outside tool leaves a proposal (one action or a plan) that the user approves in the app. That maps directly onto Jarvis's approval UI. `jarvis propose '<json>' --from "Claude Code"` would let terminal agents use the phone as their approval surface without being launched by Jarvis.

### 3.3 CLI parity
- `pg` has around 40 verbs covering everything the UI can do: add, in, move, done, rm, block, list, notes, json, start/stop timer, run, propose, pb. It is documented in one header (`pg.mjs:2-28`), takes short-prefix ids, exits non-zero with the reason on stderr, and `pg json` dumps everything. AGENTS.md teaches tools to "work through `pg`, always".
- Jarvis CLI (`apps/jarvis-daemon/src/cli/commands/`): action, brain, config, devices, doctor, mcp, pair, start, status, workspace. **Missing: `jarvis task new|list|show|cancel|follow`, `jarvis approvals list|allow|deny`, `jarvis artifact show|list`, `jarvis brain enable` (which the UI already references), and `jarvis json`.** Add them as thin HTTP clients over the existing routes (`http/routes/tasks.ts`, `approvals.ts`, `artifacts.ts`). Write an AGENTS.md section like Playgrounds' "Planning with the user / Doing a task / Changing the code".

### 3.4 Native Mac shell
- Playgrounds uses Electron (`OP/browser/main.mjs`, 815 lines); `mac/` holds only icons. Its key moves:
  - It **starts its own server on Electron's bundled Node** (`ELECTRON_RUN_AS_NODE`, `main.mjs:637`), so there is zero install.
  - It picks a port by identity (an install token plus a data-folder digest), so it never attaches to a foreign server (`:584-612`).
  - It reads PATH from the login shell so that `claude`/`ffmpeg` are found when launched from Finder (`:615`).
  - It restarts the server if it dies (`:657`), keeps reminders running when the window closes, and quits only on a double ⌘Q (`:521`).
  - Each world gets one persistent browser partition, exposed to agents over CDP 9333 plus a control API 9334 that requires an `x-pg` header (`:9-10`).
  - `browser/build.sh` makes a dev `.app` that runs the checkout directly.
- Jarvis Tauri (`apps/jarvis-desktop/src-tauri/src/*.rs`, about 1.7k lines) is better on security: per-origin IPC grants (`ipc_scope.rs`), a nav policy, deep links and a tray. **It only probes the daemon (`daemon.rs`) and tells the user to `npm install` and `jarvis start`.**
- Take: ship the daemon as a Tauri **sidecar** (`bundle.externalBin`, the daemon compiled with Node SEA or `bun build --compile`). Spawn it in `setup.rs` with identity-checked port reuse and a login-shell PATH, and supervise and restart it. Keep onboarding only for "pair a phone". Optionally install a LaunchAgent for "keep running when closed".

### 3.5 Other things worth copying
- `server/guard.mjs` blocks DNS rebinding and cross-site POSTs to the loopback API (Host allowlist, Origin==Host, Sec-Fetch-Site), with `tests/guard.test.ts`. Check that `apps/jarvis-daemon/src/http` has the equivalent for unauthenticated routes (`/v1/health`, pair).
- Tests run on their own data (`PG_DATA=<dir>`, `tests/fixture.ts`). There are 50+ small vitest files covering shared rules such as repeat, trash and undo.
- `server/live.mjs:9-50` maps raw tool calls to human steps ("Opening: github.com/...", "Filling the form", "Waiting for approval in Chrome"), throttled to 1.5s and stall-detected at 30s with a notification. Jarvis's Transcript should present agent tool calls the same way: one-line human verbs, not raw tool names.

---

## 4. ui-taste: theirs (UT) against ours (`skills/ui-taste`)

**Identical (22 files):** all 13 `references/libraries/*.md`, `motion-principles.md`, `recipes.md`, `stack-setup.md`, `taste.md`, `licensing.md`, and the scripts `detect-stack.mjs`, `fetch-sources.sh`, `setup-registries.mjs`.

**Changed:**
- `SKILL.md` grew from 163 to 205 lines. Changes: a trigger-first description; prime directive 6 "Never ship slop"; the slop-scan step at intake; workflow step 2 "Direction before pixels" with a mandatory 5-line brief and tokens-first; a mandatory **self-critique** with Playwright screenshots and an 8-row 1-5 score where anything below 4 must be fixed; and anti-pattern additions (hype copy, untouched shadcn, `rounded-2xl` everywhere, sparkles-as-AI).
- `decision-matrix.md` grew from 67 to 81 lines with a new section 0, "Visual direction A-D".
- `review-checklist.md` grew from 53 to 97 lines with Direction & system, Anti-slop, a scored critique with a Playwright sketch, and `slop-scan --strict`.

**Added:**
- `references/anti-slop.md` (204 lines, tell → why → fix, credited to gstack).
- `references/design-system.md` (245 lines: type ratios, spacing, OKLCH colour, radius/shadow, density, icons, dark mode, Tailwind v4 `@theme`, and four directions).
- `scripts/slop-scan.mjs` (452 lines).

**Lost (repo level, not skill content):** `docs/PHILOSOPHY.md`, `FAQ.md`, `INSTALL.md`, `LIBRARIES.md`, `examples/prompts.md`, `install.sh`, CHANGELOG and the CI `check.yml`. PHILOSOPHY.md held the best ideas in the original: "Frequency decides motion", "Every state is design", "**Content is design**", and "always solve at the lowest layer". Only fragments of them survive in SKILL.md. The original description's "One UI superskill" framing was dropped; that is harmless.

**Verdict: a faithful superset, with an improved process and a regressed direction.**
- Improved:
  - The screenshot-based critique is a real upgrade, because the original had no "look at it" step.
  - The token guidance is concrete: ratios, AA reference values, a `@theme` template.
  - Copy tells are now covered.
- Regressed or problematic:
  1. **Two overlapping taxonomies.** `taste.md` section 1 "registers" (Tool / Product / Editorial / Marketing / Expressive) and `design-system.md` section 9 "directions" (A Tool / B Editorial / C Warm Consumer / D Technical). The agent is told to pick both, and they disagree: there is no Product or Expressive direction and no Warm Consumer register. Merge them into one.
  2. **The scanner measures the wrong thing.** Playgrounds scores 26 "slop" and our app scores 0 "clean". The catalog is all negative (purple, glass, blobs, sparkles, gradients, radius) and teaches agents that the safe answer is to remove things. The result is our app: warm paper, one orange, system font, lots of empty space, mono kickers. Nothing is wrong and nothing is specific.
  3. **No positive craft catalog.** Nothing says: "the H1 states the user's current state"; "every section header carries a count"; "rows have a fixed grid with a time/number column in mono tabular"; "every item shows who made it"; "a page subtitle states the contract ('Nothing is shared until you approve it')"; "empty states name the exact next gesture"; "one owned identity element that encodes data (orbs = worlds)"; "use the whole desktop width for Tool surfaces". The brief has a "Signature" line but no examples of what a signature is.
  4. **Self-graded ceremony.** A 5-line brief plus an 8-row score per change is easy to fill with "4". The quick self-test Q1 ("swap the logo") is the only check that would have caught our home screen, and it is buried in anti-slop.md section 4.
  5. **The scanner has blind spots for our actual tells.** It misses uppercase mono kickers applied via a utility class (`micro-label`), arbitrary `rounded-[28px]`, and greeting headlines.
  6. `allowHues` exists, but the catalog has no "owned effect" notion: the brand's one wash or orb is a signature, not slop.

---

## 5. Prioritized upgrade list

Sizes: S ≤ 2h, M ≈ half a day to a day, L = 2-4 days.

**P0: correctness and brand coherence (do first)**
1. **S** `JA/features/brain/components/BrainScreen.tsx:29`: fix the nonexistent `jarvis brain enable`. Either add `brain.enabled` to `SETTABLE` in `apps/jarvis-daemon/src/cli/commands/config.ts:4` and say `jarvis config set brain.enabled true`, or add a `brain enable` subcommand in `cli/commands/brain.ts`.
2. **S** `JA/features/home/components/HomeScreen.tsx:15-32`: compute `running` as `status === "running"` (or tasks not waiting approval) and add a "needs your answer" line when a task is `waiting_approval` but its approval is not cached yet. Kill the "One task is running." vs "Needs approval" contradiction.
3. **S** `JA/features/approvals/components/ApprovalDecisions.tsx:14-20`: pass `risk`. For `high`, make Deny the primary (ink/neutral solid), Allow `variant="danger"` with hold-to-confirm (about 600ms) or a second tap. Fix the stale comment at `shared/ui/Button.tsx:8`.
4. **M** `apps/jarvis-desktop/ui/styles.css:2-40`, `ui/index.html`, `assets/icon.svg`: re-skin onboarding to Ember (paper/near-black, the dot-matrix mark from `JA/shared/ui/DotMark.tsx`, an ember primary with dark text). Regenerate the icons (`scripts/icons.mjs`). Re-shoot `desktop-onboarding-*.png`.
5. **S** `apps/jarvis-app/package.json`: decide on fonts. Recommendation: adopt Geist/Geist Mono (already installed): `--font-sans: "Geist Variable", -apple-system, ...`, `font-feature-settings: "ss01","cv11"`, `letter-spacing: -0.006em` on body in `styles.css:174-180`. Otherwise remove both `@fontsource` deps.

**P1: replace the template home with an operations home**
6. **L** `JA/features/home/components/HomeScreen.tsx`, `Greeting.tsx`, new `features/home/components/{TodayHeader,ActivityFeed,StatsStrip}.tsx`:
   - The H1 becomes state, not a greeting: "Wed, Dec 4 · Studio Mac" plus a 24h activity ruler of task runs coloured by status, with a now-needle.
   - Groups by who acts, each with a count: "Needs you 2", "Running 1" (agent, workspace, elapsed in mono tabular, current step from the transcript), "Done today 4" (files changed, artifacts).
   - A stats strip: "6 tasks · 2 approvals · 41 files · 1h 12m agent time".
   - Desktop (`wide:`): a 2-column grid (left: needs-you plus running; right: activity feed plus recent artifacts), max width about 1200px instead of 600px.
   - Keep the composer docked. Drop "Good evening" or reduce it to the subline.
7. **M** `JA/shared/ui/MicroLabel.tsx` and `styles.css:216-223`: replace the uppercase mono kicker with a sentence-case section header (`text-sm font-semibold text-muted`) plus a tabular count slot (`<SectionHeader title="Needs you" count={2} action=... />`). Keep `micro-label` only for true instrument readouts (the voice pill status, timestamps). This touches 23 call sites.
8. **S** `JA/features/home/components/ActiveTasks.tsx:17-21` and `tasks/components/TaskRow.tsx:19-25`: two-line rows. Line 1 is the title. Line 2 is `agent · workspace · 3m` in `text-xs text-muted`, with the status as a right-aligned word. Never truncate the title in favour of the status.
9. **S** `JA/features/home/components/Suggestions.tsx`: show quick actions only when there are fewer than 2 live items. Hide the phrase when it equals the name. Fix the mixed-language seed data.
10. **M** Primary/accent split in `styles.css:51-53`: set `--primary` to ink (`--fg` on `--bg`, as in Playgrounds `.btn.primary`). Keep ember for live signal, the voice button and counts only. Update `NavPanel.tsx:115` (New chat becomes a tonal or ink button) and `Button.tsx:10`.
11. **S** Radii: remove `rounded-[28px]`/`[24px]` (`composer/components/Composer.tsx:90`) and `rounded-[22px]` (`tasks/components/PromptBubble.tsx:26`). Map them to `--radius-xl`/`--radius-lg`. Restrict `rounded-full` in `Button.tsx:39` to icon and voice buttons; text buttons get `rounded-md` (10px), as in Playgrounds `.btn`.
12. **S** `JA/shared/ui/ScreenHeader.tsx:51`: on `wide`, a 26-32px/600/-0.03em H1 with an optional contract subline per page:
    - Brain: "Every agent reads and writes this. Newest first."
    - Artifacts: "What your agents made. Nothing leaves this computer."
    - Projects: "Folders Jarvis may work in. Add more with `jarvis workspace add`."

**P2: shared store, signatures, CLI parity (architecture)**
13. **M** Daemon: `fs.watch` on `config.paths.brainDir` in `apps/jarvis-daemon/src/brain/brain-store.ts`, debounced at 60-100ms. Publish an additive protocol event `brain.changed {slug, by, at}` in `packages/protocol/src/index.ts`. Handle it in `JA/app/eventHandlers.ts` to invalidate the brain queries and feed the activity list.
14. **M** Signatures:
    - An `author`/`by` frontmatter field on brain pages, set by `brain_put` (from the MCP client info), by `jarvis brain add --by`, and by the digest (`by: task.agent`).
    - Render it in Brain results and the home activity feed ("Claude Code · decisions/auth · 2m").
    - Show `task.agent` and `task.source` in `TaskRow` (#8).
15. **L** CLI parity in `apps/jarvis-daemon/src/cli/commands/`: `task new|list|show|cancel`, `approvals list|allow|deny`, `artifact list|show`, `json`, all as thin clients of the HTTP routes with short-id prefixes and stderr reasons. Add `jarvis propose '<json>' --from "<tool>"`, which creates an approval or proposal card in the app for terminal agents not launched by Jarvis (Playgrounds `pg propose`). Document it in an AGENTS.md "Working with Jarvis from your tool" section.
16. **M** `JA/features/brain/components/BrainScreen.tsx:33-36`: when there is no query, show "Recently changed" (author, age, type), not an empty state. Add the needed route: `GET /v1/brain/recent`, additive.
17. **M** Transcript humanization: map tool calls to one-line verbs, with stall detection that surfaces "Waiting for approval" (pattern: `OP/server/live.mjs:9-50`). The file is `JA/features/tasks/components/Transcript.tsx` plus `taskLog.ts`.

**P3: Mac shell**
18. **L** `apps/jarvis-desktop/src-tauri`: bundle the daemon as a sidecar (`tauri.conf.json` `bundle.externalBin`, the daemon compiled to a single binary). Spawn it from `setup.rs`, probe and reuse by identity (install token in `desktop.json`), import the login-shell PATH so `claude`/`codex` resolve, and supervise and restart it. Onboarding then becomes "Pair your phone" only. Optional: a LaunchAgent toggle in `tray.rs`.

**P4: fix ui-taste so it pushes toward craft**
19. **M** `skills/ui-taste/references/anti-slop.md`: add a section 0, **"Craft tells (what to add)"**, distilled from Playgrounds (§1 above): state-as-headline, counts on section headers, fixed-grid rows with a mono tabular time column, author attribution, contract subtitles, gesture-naming empty states, one owned identity element that encodes data, full use of desktop width on Tool surfaces, and 3+ type sizes between 11 and 16 for dense UI. Promote self-test Q1 (swap the logo) into SKILL.md section 6 as the first critique gate.
20. **S** `skills/ui-taste/references/design-system.md` section 9 and `references/taste.md` section 1: merge "directions" and "registers" into one table, with one name per row, and update `decision-matrix.md` section 0.
21. **M** `skills/ui-taste/scripts/slop-scan.mjs`:
    - Add rules for the tells we actually ship: a `uppercase` + `tracking-[>0.08em]` or `micro-label`-style utility used more than 5 times; `rounded-[Npx]` outside the theme; greeting headlines (`Good (morning|afternoon|evening)`, `Welcome back`); and the same accent token used for more than 2 roles.
    - Support an `owned` list in `.slopscanrc.json` so a deliberate signature (a brand wash, orbs) is not counted.
    - State in the output that the score measures absence of tells, not quality.
22. **S** Restore `UT/docs/PHILOSOPHY.md`'s six principles (especially "Content is design" and "Frequency decides motion") into `skills/ui-taste/references/taste.md` as a short preamble. Keep all files plain ASCII (the repo rule).

Suggested order: 1-5 (one day) → 7, 8, 10, 11, 12 (the visual language, about two days) → 6 (the home, about three days) → 13, 14, 16 (live and signed, about two days) → 15, 18 (parity and shell) → 19-22 (the skill, in parallel).
