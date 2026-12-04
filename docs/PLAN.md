# ULTRAPLAN - Jarvis + superskill

Status: v1 plan, approved scope (Gate A) - 2026-12-04. Owner: PM (superskill). Repo: `yigitoo/claude-jarvis` (renamed from `yigitoo/superskill`); site: https://jarvis.yigito.com.

## Turkce ozet

**Ne yapiyoruz?** Gercek hayatta bir JARVIS. Telefonundan (sesle veya yaziyla) bilgisayarina is veriyorsun; bilgisayardaki Jarvis, kodlama ajanini (Claude Code, Codex, Gemini CLI, OpenCode - hangisini istersen) bir **urun studyosu** gibi calistiriyor: PM isi analiz ediyor, PRD ve API sozlesmesi yaziyor, is emirlerini Frontend (ui-taste ile, AI slop olmadan), Backend (guvenlik acigi birakmadan, olceklenebilir) ve Marketing'e dagitiyor, review ve testten gecirip ship ediyor ve lansmanini yapiyor. Riskli her adimda telefonuna onay karti dusuyor. Ogrendigi her sey Markdown "beyin"de (gbrain mantigi) tutuluyor ve tum asistanlar ayni hafizayi paylasiyor.

**Dort parca:**
1. `skills/superskill` - beyin/yontem: PM + FE + BE + Marketing + QA skill'leri (47 skill), sablonlar, scriptler. Tek basina da kurulabilir.
2. `apps/jarvis-daemon` - bilgisayardaki servis: esleme (QR), cihaz token'i, gorev kuyrugu, ajan adapter'lari, onaylar, beyin + MCP sunucusu.
3. `apps/jarvis-app` - telefona kurulan PWA: ses/yazi komut, canli akis, onaylar, beyin arama.
4. `packages/protocol` - ikisinin arasindaki donmus sozlesme.

**Baglanti:** Ayni Wi-Fi veya disarida Tailscale (HTTPS, acik port yok). **Yol haritasi:** M0 temel (bu PR) -> M1 Jarvis cekirdek -> M2 ses + bildirim -> M3 coklu ajan + beyin -> M4 native app + "studio" panosu -> v1.0 lansman.

---

## 1. Vision and problem

**Vision:** one sentence you say to your phone becomes shipped, secure, well-designed, marketed software - with you approving only the decisions that matter.

**Problem today (for a solo builder / small team):**
- Coding agents are powerful but live in a terminal on one machine; you must be at the desk.
- They have no product discipline by default: they code before they understand, build UIs that look like every other AI demo ("AI slop"), and leave security and scale to luck.
- Each assistant (Claude Code, Codex, Gemini, Cursor) has its own memory silo; context is lost between sessions and tools.
- Shipping is more than code: positioning, copy, launch and growth are usually skipped.

**Insight:** the agent is not the bottleneck; *process, taste, guardrails, memory and reach* are. We supply all five.

## 2. Users

| Persona | Job to be done | Win condition |
|---|---|---|
| **Solo founder-engineer** (primary, = Yigit) | "When I have an idea or a fix while away from my desk, I want to hand it to my computer and get a reviewed result, so I keep momentum." | Uses Jarvis daily; ships features from the phone |
| Indie hacker / small agency | "Run a mini product team without hiring one." | Ships a launch-ready MVP in days with real positioning |
| Senior engineer using agents | "Make agents follow TDD, review, security gates." | Installs only the skill; agent output passes their review |

Anti-persona: teams wanting a hosted multi-tenant SaaS agent platform (not v1).

## 3. Product pillars and requirements

### P1 - superskill (the method)
- Router + operating model; sizes work XS-L so ceremony scales.
- PM: intake (challenge the premise), discovery, PRD with Given/When/Then, prioritization, planning into work orders, multi-lens plan review (CEO/design/eng/devex), orchestration with ledger + rulings, delivery (Gate C), metrics.
- Engineering: TDD, systematic debugging, verification-before-completion, review panel, real-browser QA, git workflow, performance.
- Frontend: architecture + a11y (WCAG 2.2 AA) + Core Web Vitals + mobile/PWA, and **ui-taste** for design with an anti-slop system (direction before pixels, design tokens, scored self-critique with screenshots, `slop-scan`).
- Backend: stack selection ("boring tech"), modular monolith first, contract-first OpenAPI + RFC 9457, data/migrations, **security** (OWASP Top 10:2025 + ASVS 5.0 + LLM Top 10), **threat modeling** (STRIDE), **scalability** (capacity math, load tests, resilience), operations (OTel, SLOs, DORA), AI features.
- Marketing: positioning, copy deck (copy keys consumed by FE), launch, SEO, growth, content/social.
- Templates (16), role prompts (5), scripts (`init`, `new`, `board`, `detect-stack`), Claude Code plugin (agents + hooks incl. a destructive-command guard, on by default).
- **Assistant-agnostic packaging:** Claude Code skill/plugin; `AGENTS.md` entry for Codex/OpenCode; Gemini CLI context file; Cursor rule pointer. Same skills, thin per-assistant shims.

### P2 - Jarvis daemon (the hands)
- Runs on the user's computer, `127.0.0.1:7777` only; remote access exclusively through `tailscale serve` (HTTPS). Never binds public interfaces by default.
- Pairing: `jarvis pair` -> QR with one-time 8-char code (5 min TTL, single use, rate limited) -> device bearer token (stored as SHA-256 hash, revocable).
- Workspaces: allow-listed project folders, added only from the computer's CLI.
- Tasks: `ask` (read-only), `plan` (writes only `docs/superskill/**`), `build` (full, with approvals). One running task per workspace; queue; cancel; follow-ups resume the agent session.
- **Agent adapters:** claude-code (Agent SDK, per-tool approvals), codex, gemini, opencode (sandboxed modes; no "yolo").
- Approvals: risk classifier (low/medium/high), high risk always goes to the phone, 10-minute expiry = deny, "allow for this task".
- Live events over SSE with replay (`Last-Event-ID`), heartbeats; secrets redacted from events.
- **Brain** (gbrain idea): `~/.jarvis/brain/*.md` with frontmatter + `[[wikilinks]]`; keyword search + backlinks; task digests written automatically; relevant pages injected into new tasks; exposed to every assistant through `jarvis mcp` (stdio MCP) and `jarvis brain` CLI.
- Ops: `jarvis doctor`, audit log (JSONL), launchd/systemd units, persisted tasks.

### P3 - Jarvis app (the voice)
- Installable PWA (iOS + Android + desktop), served by the daemon (same origin, strict CSP).
- Pair screen (QR deep link + manual code), command composer (push-to-talk via Web Speech API, TR + EN), mode + agent picker, live task view (markdown, tool timeline, usage), follow-ups, cancel, approvals sheet with countdown + haptics, brain search, settings/devices.
- Design bar: tool-grade (Linear/Things/Raycast class), one accent, real type scale, dark mode, 44px targets, reduced-motion aware. Must pass ui-taste rubric >= 4/5 on every dimension and `slop-scan`.

### P5 - Senses and hands (vision, gestures, actions)
- **Look:** camera snapshot (phone or Mac webcam) attached to a task; the agent sees what you show it.
- **Gestures:** MediaPipe Gesture Recognizer runs on-device in the app (frames never leave the device); a held gesture (Open_Palm, Closed_Fist, Pointing_Up, Thumb_Up/Down, Victory, ILoveYou) triggers a bound action.
- **Actions:** computer-defined only (`jarvis action add`): open app, open URL, open path in a workspace, run a stored task, media keys. Voice phrases ("Spotify'i ac") and gestures map to them; the phone can never create arbitrary commands.
- **Wake word:** opt-in hands-free mode - "Jarvis, ..." starts a command.

### P6 - Live artifacts ("make me a report and show it")
- The agent publishes markdown, tables, Vega-Lite charts or self-contained HTML reports through the `show_artifact` MCP tool; the daemon versions them and every open app re-renders instantly (`artifact.updated`).
- HTML runs in `<iframe sandbox="allow-scripts">` with a no-network CSP - reports can be rich but cannot reach the token or the internet.
- Modular layout: task stream | artifact split on desktop, full-screen sheet on phone; pin, focus, delete.

### P7 - Jarvis for Mac (desktop)
- Tauri v2 app: translucent vibrancy window with inset traffic lights, menubar tray, Option+Space HUD (Spotlight-style command bar), native notifications for approvals and finished tasks, camera/mic permissions, autostart, single instance.
- Loads the same app from the local daemon (one UI codebase) and switches to a desktop layout; `.dmg` built by CI on macOS runners.

### Engineering standard (all Jarvis source)
Clean Code, DRY, SOLID - enforced by `clean-code`: protocol is the single source of truth for types, constants defined once, thin routes -> services -> adapters, registries for adapters/actions/renderers, injected dependencies, files under ~300 lines, strict TypeScript without `any`. A dedicated clean-code review pass runs before every release.

### P4 - Protocol (the contract)
- `packages/protocol`: zod schemas + route table; additive-only changes in v1, breaking -> `/v2` + ADR.

## 4. Architecture

```mermaid
flowchart LR
  Phone["Jarvis app (PWA)\nphone / desktop"] -- "HTTPS via Tailscale\nBearer device token" --> Serve["tailscale serve"]
  Serve --> D["jarvis daemon\n127.0.0.1:7777"]
  D --> Q["Task queue\n(per workspace)"]
  Q --> A{"Agent adapter"}
  A --> CC["Claude Code\n(Agent SDK)"]
  A --> CX["Codex CLI"]
  A --> GM["Gemini CLI"]
  A --> OC["OpenCode"]
  CC & CX & GM & OC --> W["Workspace repo\n+ superskill skill"]
  D <--> B[("Brain\n~/.jarvis/brain/*.md")]
  B <-- "jarvis mcp (stdio)" --> Other["Any MCP client\nClaude Code / Codex / Cursor"]
  D -- "SSE events\napproval.requested" --> Phone
```

Key decisions (each becomes an ADR in `docs/adr/`):
1. **PWA before native** - installs today without stores; Expo app in M4 reuses `packages/protocol`.
2. **Tailscale, not a relay** - zero open ports, zero hosting, WireGuard encryption, valid HTTPS certs (needed for PWA install + microphone).
3. **Local-first files over a database** - JSON for tasks/devices, Markdown for brain; inspectable, git-friendly, no services to run.
4. **Adapters over lock-in** - the daemon owns task lifecycle; agents are swappable workers.
5. **Approvals as the safety valve** - autonomy between gates, human decision on risk.
6. **Monorepo with npm workspaces**, TypeScript strict, zod at every boundary.

## 5. Security model (threat model summary)

| Threat | Mitigation |
|---|---|
| Stranger reaches the daemon | Loopback bind; remote only over the user's tailnet; bearer token on every route; no CORS for foreign origins |
| Stolen / lost phone | `jarvis devices revoke`; tokens hashed at rest; app sign-out revokes itself |
| Pairing code brute force | 8 chars, 5-min TTL, single use, 5/min/IP rate limit, failed-auth throttling |
| Prompt injection from repo/web content makes the agent run something harmful | Mode-scoped tools; risk classifier; high risk always needs phone approval; destructive-pattern guard; workspace path confinement; no shell from the API directly |
| Secret leakage via events/logs | Redaction of env-like values and tokens in approvals, events, audit log; `.env` writes are high risk |
| Malicious web page in phone browser | Same-origin app, strict CSP, `frame-ancestors 'none'`, token never in URLs (pair code is one-time) |
| Supply chain | Lockfile, minimal deps, `npm audit`/OSV-Scanner in CI, pinned actions |
| Runaway cost / loops | maxTurns, per-task budget display, cancel from phone, one task per workspace |

Out of scope for v1: multi-user tenancy, end-to-end encryption beyond WireGuard/TLS, remote desktop control.

## 6. Roadmap

| Milestone | Scope | Exit criteria |
|---|---|---|
| **M0 Foundation** (done in this PR) | superskill complete (all skills, templates, prompts, scripts, plugin, hooks), ui-taste anti-slop upgrade, protocol v1, daemon + PWA first cut, docs, CI | CI green; scripts pass on fixture; daemon tests + app tests + build green; screenshots reviewed |
| **M1 Jarvis core** | Harden daemon (service install, doctor, crash recovery), PWA polish, end-to-end on a real phone over Tailscale, ADRs written | Yigit runs 10 real tasks from the phone in a week; zero auth bugs |
| **M1.5 Senses + Mac** (built in this PR; real-device validation pending) | Camera Look, gesture actions, live artifacts, Mac desktop app with HUD | Gesture opens an app on the Mac; a requested report appears live on phone and Mac |
| **M2 Voice + notifications** | Web Push (iOS home-screen apps 16.4+), "Jarvis" voice replies (TTS), optional local STT on the daemon (whisper.cpp class, hex-style) for browsers without SpeechRecognition | Approve a risky step from the lock screen notification flow |
| **M3 Multi-agent + brain** | Codex/Gemini/OpenCode adapters hardened, brain auto-linking, `jarvis mcp` in Claude Code + Codex + Cursor docs, per-assistant shims for superskill | Same decision found from two different assistants |
| **M4 Native + studio** | Expo app (share sheet, widgets, better push), studio board view of work orders (`board.mjs --json` over the API), multi-workspace dashboard | App store TestFlight build |
| **v1.0 Launch** | Docs site, demo video, launch plan executed (Show HN, X, Product Hunt, communities) | Launch metrics below |

## 7. Work breakdown (M0) and owners

| Lane | Work | Status |
|---|---|---|
| Skill pack | 47 skills behind the `superskill` router: PM (10), engineering (9), frontend (3 incl. ui-taste), backend (9), marketing (6), learning and thinking (9); `scripts/check-skills.mjs` in CI | done |
| Tooling | templates, prompts, scripts (init, new, board, detect-stack), plugin, agents (4), hooks, `install.sh` for the whole pack | done |
| Protocol | `packages/protocol` v1 frozen, additive extensions for agents, brain, attachments, actions, gestures, artifacts | done |
| Daemon | pairing, devices, workspaces, task queue, adapters (Claude Code SDK, Codex, Gemini, OpenCode), approvals, brain + `jarvis mcp`, actions, artifacts; 121 tests | done |
| PWA | pair, home, tasks, approvals, live artifacts (markdown, table, chart, sandboxed html), actions, camera gestures, wake word, brain, settings, `/hud`; 72 tests + Playwright smoke; slop-scan 0 | done |
| Mac desktop | Tauri v2 shell: menu bar, Option+Space HUD, notifications, Dock badge, launch at login; macOS + Linux release workflow on `desktop-v*` tags | built; not yet run on a real Mac, release workflow not yet triggered |
| Repo | README, docs/, examples/, NOTICE, LICENSE, CHANGELOG, CONTRIBUTING, ADR-0001..0006, CI, release | done |

## 8. Success metrics

- **North Star:** tasks completed from the phone per week that end in a merged change or published artifact.
- Inputs: paired devices active weekly; approval response time (median < 2 min); task success rate (succeeded / finished) > 80%; % tasks with verification evidence = 100%.
- Quality guardrails: zero critical security findings in review; ui-taste rubric >= 4/5; `slop-scan` clean on shipped UI; CI green on main.
- Open-source: stars, installs (`npx skills add`, plugin installs), external contributors, issues closed within 7 days.
- Launch targets (v1.0, first 30 days): 1,000 GitHub stars; 100 weekly active Jarvis installs. These are bets, reviewed at the Learn phase.

## 9. Go-to-market

- **Positioning:** "Jarvis - your computer's coding agents, run as a product studio, from your phone." Category: personal agent studio. Alternatives: sitting at the terminal; hosted agent IDEs; vendor remote features. Unique: assistant-agnostic, local-first, product discipline (PM -> FE/BE/MKT), anti-slop design, approvals on the phone.
- **Channels:** Show HN (follow showhn rules: something people can try), X build-in-public thread with screen recordings, Product Hunt, r/ClaudeAI-type communities (no spam), Turkish dev community, Claude Code / Codex user groups.
- **Assets:** 60-second demo video (phone voice -> PR), README GIFs, docs site, example repo (`examples/saas-waitlist`).

## 10. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Agent SDK / CLI flags change | Med | Med | Adapters isolated; fixture tests; doctor reports versions |
| iOS PWA limits (mic, push) | Med | Med | HTTPS via Tailscale; text fallback; Expo in M4 |
| Users expose daemon publicly | Low | High | Loopback default; loud warnings; docs; `doctor` check |
| Prompt injection leads to damage | Med | High | Approvals, guard, path confinement, read-only ask mode |
| Scope explosion ("everything") | High | Med | Milestones with exit criteria; skill rule "rulings not stalls"; non-goals below |
| Vendor ships similar remote feature | High | Low | Our moat is assistant-agnostic + method + local-first |

## 11. Non-goals (v1)

Hosted cloud service; team accounts/RBAC; controlling arbitrary desktop apps; running untrusted third-party skills; billing.

## 12. Open questions (decide at the named gate)

1. Default agent when several are installed (proposal: claude-code if available). - Gate B, M1
2. Brain sync across machines (git remote vs Tailscale-shared daemon). - M3
3. Name collision check for "Jarvis" before marketing launch (trademark search). - before v1.0
