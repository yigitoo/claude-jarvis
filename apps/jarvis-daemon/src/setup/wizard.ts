import { basename, join, resolve } from "node:path";
import type { AgentInfo } from "@superskill/protocol";
import type { AuthHint } from "../agents/claude-detect.js";
import type { ConfigStore } from "../config/config.js";
import { ConfigError } from "../config/config.js";
import { UserNameSchema, type Config } from "../config/schema.js";
import type { Check } from "../cli/checks.js";
import type { CliIO } from "../cli/io.js";
import { PromptInterrupted, type Choice, type Prompter } from "../cli/prompt.js";
import { formatCommand, type RunResult, type RunSpec, type Runner } from "./runner.js";
import { launchAgentLog, launchAgentPath, LAUNCH_AGENT_LABEL, renderLaunchAgent, renderSystemdUnit, systemdUnitPath } from "./service.js";

export const STEP_NAMES = ["welcome", "name", "prereqs", "agent", "workspaces", "skills", "voice", "phone", "service", "pair", "summary"] as const;
export type StepName = (typeof STEP_NAMES)[number];
/** Steps that do something (welcome and summary only talk). */
const WORK_STEPS: readonly StepName[] = STEP_NAMES.filter((s) => s !== "welcome" && s !== "summary");

const TITLES: Record<StepName, string> = {
  welcome: "Welcome",
  name: "Your name",
  prereqs: "Prerequisites",
  agent: "Coding agent",
  workspaces: "Workspaces",
  skills: "Skill pack",
  voice: "Voice",
  phone: "Phone access",
  service: "Background service",
  pair: "Pair your phone",
  summary: "Summary",
};

export const NAME_MAX = 64;
const DEFAULT_TTS_VOICE = "bm_george";
/** Only package-manager installs from a hint are offered; anything else is printed, never run. */
const INSTALLERS = new Set(["uv", "pip", "pip3", "pipx", "brew"]);
function Jarvis_TTS_HINT_SAFE(argv: string[] | null): string[] | null {
  return argv && INSTALLERS.has(argv[0]!) ? argv : null;
}
const MB = 1024 * 1024;
const DAEMON_WAIT_MS = 15_000;
const DAEMON_POLL_MS = 500;

export interface Style {
  color: boolean;
  unicode: boolean;
}

/** One speech model the voice step may download. */
export interface SpeechModelInfo {
  id: string;
  kind: string;
  bytes: number;
  verified: boolean;
}

/** Everything setup touches, injected so tests run it with fakes. */
export interface SetupDeps {
  io: CliIO;
  config: ConfigStore;
  prompt: Prompter;
  runner: Runner;
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  home: string;
  cwd: string;
  uid: number | null;
  nodePath: string;
  /** Absolute path of the `jarvis` launcher, for service files; null when it is not on PATH. */
  jarvisPath: string | null;
  /** How to run `jarvis start` from here (the launcher, or node + this script). */
  jarvisCommand: { cmd: string; args: string[] };
  /** Checkout holding install.sh and skills/ (null when not run from a checkout). */
  repoRoot: string | null;
  style: Style;
  prerequisites(): Check[] | Promise<Check[]>;
  detectAgents(): Promise<AgentInfo[]>;
  claudeAuth(): AuthHint;
  daemonRunning(): Promise<boolean>;
  /** Shows the pairing QR (the `jarvis pair` code path). */
  pair(): Promise<number>;
  arch: string;
  /** Speech out (src/speech/tts/setup.ts). */
  tts: {
    /** Kokoro readiness without changing config. */
    checkKokoro(): Promise<{ ready: boolean; detail?: string; hint?: string }>;
    enableKokoro(choice: { voice?: string }): void;
  };
  speech: {
    /** True when this build has the Parakeet provider (read from the config schema and catalog). */
    parakeetAvailable(): boolean;
    models(): SpeechModelInfo[];
    whisperBinary(): string | null;
    parakeetBinary(): string | null;
    /** Downloads and verifies models with progress (the `jarvis speech download` code path). */
    download(ids: string[]): Promise<number>;
  };
  files: {
    exists(path: string): boolean;
    read(path: string): string | null;
    write(path: string, data: string): void;
  };
  sleep(ms: number): Promise<void>;
}

export interface SetupOptions {
  /** Take every default without asking. */
  yes: boolean;
  /** Show what would run; change nothing. */
  dryRun: boolean;
  /** Run only this step (and re-run it even when it is already done). */
  step?: StepName;
}

type Outcome = "configured" | "already" | "skipped" | "needs" | "failed";

/** What happened, for the closing summary. */
export class SetupReport {
  readonly configured: string[] = [];
  readonly already: string[] = [];
  readonly skipped: string[] = [];
  readonly needs: string[] = [];
  readonly failed: string[] = [];
  readonly commands: RunSpec[] = [];

  add(kind: Outcome, text: string): void {
    ({ configured: this.configured, already: this.already, skipped: this.skipped, needs: this.needs, failed: this.failed })[kind].push(text);
  }
}

const ANSI = { bold: [1, 22], dim: [2, 22], green: [32, 39], yellow: [33, 39], red: [31, 39], cyan: [36, 39] } as const;

export class SetupWizard {
  readonly report = new SetupReport();
  private userName: string | null = null;
  private serviceRunning = false;

  constructor(
    private readonly d: SetupDeps,
    private readonly o: SetupOptions,
  ) {}

  // ---------- output ----------

  private paint(kind: keyof typeof ANSI, s: string): string {
    if (!this.d.style.color) return s;
    const [a, b] = ANSI[kind];
    return `\u001b[${a}m${s}\u001b[${b}m`;
  }
  private mark(kind: "ok" | "warn" | "fail"): string {
    const u = this.d.style.unicode;
    if (kind === "ok") return this.paint("green", u ? "✓" : "ok");
    if (kind === "warn") return this.paint("yellow", u ? "!" : "!!");
    return this.paint("red", u ? "✗" : "xx");
  }
  private out(s = ""): void {
    this.d.io.out(s);
  }
  private ok(s: string): void {
    this.out(`  ${this.mark("ok")} ${s}`);
  }
  private warn(s: string): void {
    this.out(`  ${this.mark("warn")} ${s}`);
  }
  private fail(s: string): void {
    this.out(`  ${this.mark("fail")} ${s}`);
  }
  private note(s: string): void {
    this.out(`    ${this.paint("dim", s)}`);
  }
  private tilde(p: string): string {
    return p === this.d.home || p.startsWith(this.d.home + "/") ? `~${p.slice(this.d.home.length)}` : p;
  }

  // ---------- questions (logged when answered by default) ----------

  private async text(q: string, def?: string): Promise<string> {
    if (this.o.yes) {
      this.note(`${q} -> ${def || "(none)"}`);
      return def ?? "";
    }
    return this.d.prompt.text(q, def);
  }
  private async confirm(q: string, def: boolean): Promise<boolean> {
    if (this.o.yes) {
      this.note(`${q} -> ${def ? "yes" : "no"}`);
      return def;
    }
    return this.d.prompt.confirm(q, def);
  }
  private async select<T extends string>(q: string, choices: readonly Choice<T>[], def: T): Promise<T> {
    if (this.o.yes) {
      this.note(`${q} -> ${choices.find((c) => c.value === def)?.label ?? def}`);
      return def;
    }
    return this.d.prompt.select(q, choices, def);
  }

  // ---------- effects (all refused in --dry-run) ----------

  /** `tailscale serve ...` rather than `/usr/bin/tailscale serve ...` when the name resolves to it. */
  private display(spec: RunSpec): string {
    const j = this.d.jarvisCommand;
    if (spec.cmd === j.cmd && j.args.every((a, i) => spec.args[i] === a)) return formatCommand("jarvis", spec.args.slice(j.args.length));
    const base = basename(spec.cmd);
    return formatCommand(this.d.runner.which(base) === spec.cmd ? base : this.tilde(spec.cmd), spec.args);
  }

  /** Runs a command through the injected runner, showing it first. Writes are only printed in --dry-run. */
  private async exec(spec: RunSpec): Promise<RunResult> {
    const shown = this.display(spec);
    if (spec.write) {
      this.report.commands.push(spec);
      if (this.o.dryRun) {
        this.out(`    ${this.paint("cyan", "would run:")} ${shown}`);
        return { code: 0, stdout: "", stderr: "" };
      }
      this.out(`    ${this.paint("cyan", "$")} ${shown}`);
    }
    return this.d.runner.run(spec);
  }

  private updateConfig(what: string, fn: (cfg: Config) => void): void {
    if (this.o.dryRun) {
      this.note(`would set ${what} in ${this.tilde(this.d.config.paths.config)}`);
      return;
    }
    this.d.config.update(fn);
  }

  private writeFile(path: string, data: string): void {
    if (this.o.dryRun) {
      this.note(`would write ${this.tilde(path)}`);
      return;
    }
    this.d.files.write(path, data);
    this.note(`wrote ${this.tilde(path)}`);
  }

  // ---------- driver ----------

  async run(): Promise<number> {
    const only = this.o.step;
    const steps = only ? [only] : STEP_NAMES;
    try {
      for (const s of steps) {
        if (s !== "welcome" && s !== "summary") this.out(`\n${this.paint("bold", `[${WORK_STEPS.indexOf(s) + 1}/${WORK_STEPS.length}] ${TITLES[s]}`)}`);
        await this.runStep(s, only === s);
      }
      if (only && only !== "summary") this.summary();
    } catch (err) {
      if (err instanceof PromptInterrupted) {
        this.out("");
        this.out("Setup stopped. Steps already finished are kept.");
        this.out("Run `jarvis setup` to continue; finished steps are skipped.");
        return 130;
      }
      throw err;
    }
    return this.report.failed.length ? 1 : 0;
  }

  private async runStep(s: StepName, forced: boolean): Promise<void> {
    switch (s) {
      case "welcome":
        return this.welcome();
      case "name":
        return this.name(forced);
      case "prereqs":
        return this.prereqs();
      case "agent":
        return this.agent(forced);
      case "workspaces":
        return this.workspaces(forced);
      case "skills":
        return this.skills(forced);
      case "voice":
        return this.voice(forced);
      case "phone":
        return this.phone(forced);
      case "service":
        return this.service(forced);
      case "pair":
        return this.pair();
      case "summary":
        return this.summary();
    }
  }

  // ---------- 1. welcome ----------

  private welcome(): void {
    this.out(this.paint("bold", "Jarvis setup"));
    this.out("");
    this.out("This sets up Jarvis on this computer in a few short steps: your name, a");
    this.out("coding agent, project folders, voice, phone access over Tailscale, and pairing.");
    this.out("Finished steps are skipped. Every command is shown before it runs.");
    if (this.o.dryRun) this.out(this.paint("yellow", "Dry run: nothing will be changed."));
    if (this.o.yes) this.out("Using defaults for every question (--yes).");
    this.out("Press Ctrl-C at any time and run `jarvis setup` later to continue.");
  }

  // ---------- 1b. name ----------

  /** Suggested name: macOS full name (`id -F`), then git user.name, then the login name. */
  async osName(): Promise<string | null> {
    const first = async (cmd: string, args: string[]): Promise<string | null> => {
      if (!this.d.runner.which(cmd)) return null;
      const r = await this.d.runner.run({ cmd, args, write: false, timeoutMs: 3000 });
      const v = r.code === 0 ? r.stdout.trim().split("\n")[0]?.trim() : "";
      return v ? v : null;
    };
    const candidates = [
      this.d.platform === "darwin" ? await first("id", ["-F"]) : null,
      await first("git", ["config", "--global", "user.name"]),
      this.d.env.USER ?? this.d.env.USERNAME ?? this.d.env.LOGNAME ?? null,
    ];
    for (const c of candidates) {
      const v = c ? UserNameSchema.safeParse(c.slice(0, NAME_MAX)) : null;
      if (v?.success) return v.data;
    }
    return null;
  }

  private async name(forced: boolean): Promise<void> {
    const current = this.d.config.get().user.name;
    if (current && !forced) {
      this.userName = current;
      this.ok(`Jarvis calls you ${current}.`);
      this.report.add("already", `name: ${current}`);
      return;
    }
    const def = current ?? (await this.osName()) ?? undefined;
    let chosen: string | null = null;
    while (chosen === null) {
      const raw = (await this.text("What should Jarvis call you?", def)).trim() || def || "";
      if (!raw) {
        if (this.o.yes) break;
        this.warn("Type a name, or press Ctrl-C to stop.");
        continue;
      }
      if (raw.length > NAME_MAX) {
        if (this.o.yes) {
          chosen = raw.slice(0, NAME_MAX).trim();
          break;
        }
        this.warn(`Keep it to ${NAME_MAX} characters or fewer.`);
        continue;
      }
      chosen = raw;
    }
    if (!chosen) {
      this.report.add("skipped", "name (no default found): jarvis setup --step name");
      return;
    }
    const name = chosen;
    this.userName = name;
    if (name === current) {
      this.ok(`Jarvis calls you ${name}.`);
      this.report.add("already", `name: ${name}`);
      return;
    }
    this.updateConfig("user.name", (c) => {
      c.user.name = name;
    });
    this.ok(`Jarvis will call you ${name}. It stays in ${this.tilde(this.d.config.paths.config)}.`);
    this.report.add("configured", `name: ${name}`);
  }

  // ---------- 2. prerequisites ----------

  private async prereqs(): Promise<void> {
    const checks = await this.d.prerequisites();
    for (const c of checks) {
      const line = `${c.label}: ${c.detail}`;
      if (c.level === "ok") this.ok(line);
      else if (c.level === "warn") this.warn(line);
      else {
        this.fail(line);
        this.report.add("needs", line);
      }
    }
    const git = this.d.runner.which("git");
    if (git) this.ok("git: found");
    else this.warn(`git: not found - ${this.installHint("git")}`);
  }

  private installHint(pkg: "git" | "whisper" | "tailscale"): string {
    const p = this.d.platform;
    const brew = !!this.d.runner.which("brew");
    const table = {
      git: { darwin: "xcode-select --install (or brew install git)", linux: "sudo apt install git (or your distro's package)", win32: "winget install Git.Git" },
      whisper: {
        darwin: "brew install whisper-cpp",
        linux: brew ? "brew install whisper-cpp" : "build whisper.cpp (github.com/ggml-org/whisper.cpp) and put whisper-server on PATH",
        win32: "build whisper.cpp and put whisper-server.exe on PATH",
      },
      tailscale: { darwin: "brew install --cask tailscale (or https://tailscale.com/download/mac)", linux: "curl -fsSL https://tailscale.com/install.sh | sh   (asks for sudo; run it yourself)", win32: "winget install tailscale.tailscale" },
    } as const;
    const row = table[pkg] as Record<string, string>;
    return row[p] ?? row.linux!;
  }

  // ---------- 3. coding agent ----------

  private async agent(forced: boolean): Promise<void> {
    const agents = await this.d.detectAgents();
    for (const a of agents) {
      if (a.available) this.ok(`${a.name}${a.isDefault ? " (default)" : ""}`);
      else this.note(`${a.name}: not found`);
    }
    const available = agents.filter((a) => a.available);
    if (available.length === 0) {
      this.fail("No coding agent found.");
      this.report.add("needs", "install Claude Code: https://docs.anthropic.com/en/docs/claude-code");
      return;
    }
    const cfg = this.d.config.get();
    let chosen = cfg.defaultAgent;
    const currentOk = available.some((a) => a.id === chosen);
    if (available.length > 1 || !currentOk) {
      const def = currentOk ? chosen : available[0]!.id;
      if (!forced && currentOk && this.o.yes) chosen = def;
      else chosen = await this.select("Which agent should Jarvis use by default?", available.map((a) => ({ value: a.id, label: a.name })), def);
    }
    if (chosen !== cfg.defaultAgent) {
      const pick = chosen;
      this.updateConfig("defaultAgent", (c) => {
        c.defaultAgent = pick;
      });
      this.report.add("configured", `default agent: ${available.find((a) => a.id === pick)?.name ?? pick}`);
    } else this.report.add("already", `default agent: ${available.find((a) => a.id === chosen)?.name ?? chosen}`);

    if (chosen === "claude-code") {
      const auth = this.d.claudeAuth();
      if (auth.signedIn) this.ok(`Claude sign-in: ${auth.detail}`);
      else {
        this.warn("Claude sign-in: not found.");
        this.note("Run `claude` once and type /login, or export ANTHROPIC_API_KEY in your shell profile.");
        this.note("Jarvis never asks for or stores your key.");
        this.report.add("needs", "sign in to Claude Code: run `claude`, then /login");
      }
    } else {
      this.note("Make sure it is signed in: run it once in a terminal.");
    }
  }

  // ---------- 4. workspaces ----------

  private expand(p: string): string {
    return resolve(this.d.cwd, p === "~" ? this.d.home : p.startsWith("~/") ? join(this.d.home, p.slice(2)) : p);
  }

  private async gitTop(dir: string): Promise<string | null> {
    if (!this.d.runner.which("git")) return null;
    const r = await this.d.runner.run({ cmd: "git", args: ["-C", dir, "rev-parse", "--show-toplevel"], write: false, timeoutMs: 3000 });
    return r.code === 0 && r.stdout.trim() ? resolve(r.stdout.trim()) : null;
  }

  private async workspaces(forced: boolean): Promise<void> {
    const existing = this.d.config.get().workspaces;
    if (existing.length && !forced) {
      for (const w of existing) this.ok(`${w.name} - ${this.tilde(w.path)}`);
      this.report.add("already", `workspaces: ${existing.map((w) => w.name).join(", ")}`);
      return;
    }
    this.out("  Jarvis only works inside folders you allow here. You can add more later");
    this.out("  with `jarvis workspace add <path>`.");
    const top = await this.gitTop(this.d.cwd);
    const known = (p: string): boolean => this.d.config.get().workspaces.some((w) => resolve(w.path) === p);
    let suggestion = top && top !== resolve(this.d.home) && !known(top) ? top : undefined;
    const added: string[] = [];
    for (;;) {
      const answer = await this.text(added.length ? "Another project folder? (Enter to finish)" : "Project folder to allow (Enter to skip)", suggestion ? this.tilde(suggestion) : undefined);
      suggestion = undefined;
      if (!answer) break;
      const abs = this.expand(answer);
      if (this.o.dryRun) {
        if (!this.d.files.exists(abs)) this.warn(`Not a directory: ${abs}`);
        else {
          this.note(`would add workspace ${abs}`);
          added.push(abs);
        }
      } else {
        try {
          const ws = this.d.config.addWorkspace(abs);
          this.ok(`Added ${ws.name} - ${this.tilde(ws.path)}`);
          added.push(ws.name);
        } catch (err) {
          if (!(err instanceof ConfigError)) throw err;
          this.warn(err.message);
        }
      }
      if (this.o.yes) break;
    }
    if (added.length) this.report.add("configured", `workspaces: ${added.join(", ")}`);
    else if (this.d.config.get().workspaces.length) this.report.add("already", "workspaces");
    else this.report.add("needs", "allow a project folder: jarvis workspace add <path>");
  }

  // ---------- 5. skill pack ----------

  private async skills(forced: boolean): Promise<void> {
    const dest = join(this.d.home, ".claude", "skills");
    const marker = join(dest, "superskill", ".superskill-pack");
    if (this.d.files.exists(marker) && !forced) {
      this.ok(`superskill skills are installed in ${this.tilde(dest)}.`);
      this.report.add("already", "skill pack");
      return;
    }
    const script = this.d.repoRoot ? join(this.d.repoRoot, "install.sh") : null;
    const bash = this.d.runner.which("bash");
    if (!script || !this.d.files.exists(script) || !bash) {
      this.warn(!bash ? "bash not found; the skill-pack installer needs it." : "No Jarvis checkout found next to this command.");
      this.report.add("skipped", "skill pack: curl -fsSL https://raw.githubusercontent.com/yigitoo/claude-jarvis/main/install.sh | bash");
      return;
    }
    this.out("  The superskill skills teach Claude Code how to plan, build, review and ship.");
    if (!(await this.confirm(`Install them into ${this.tilde(dest)}?`, true))) {
      this.report.add("skipped", "skill pack: jarvis setup --step skills");
      return;
    }
    const agents = await this.confirm(`Also add the four role subagents to ${this.tilde(join(this.d.home, ".claude", "agents"))}?`, true);
    const r = await this.exec({ cmd: bash, args: [script, ...(agents ? ["--agents"] : [])], write: true, inherit: true });
    if (r.code === 0) {
      if (!this.o.dryRun) this.ok("Skill pack installed.");
      this.report.add("configured", `skill pack${agents ? " and subagents" : ""}`);
    } else {
      this.fail(`The skill-pack installer exited with ${r.code}.`);
      this.report.add("failed", `skill pack: re-run with jarvis setup --step skills`);
    }
  }

  // ---------- 6. voice ----------

  private selectedModels(provider: string): SpeechModelInfo[] {
    const s = this.d.config.get().speech;
    const ids = new Set([s.model, s.vadModel ?? "", ...(provider === "parakeet" ? [s.parakeet.model] : [])].filter(Boolean));
    return this.d.speech.models().filter((m) => ids.has(m.id));
  }

  private async voice(forced: boolean): Promise<void> {
    const sttSettled = await this.speechIn(forced);
    await this.speechOut(forced || !sttSettled);
  }

  /** Speech to text. Returns true when it was already set up and nothing was asked. */
  private async speechIn(forced: boolean): Promise<boolean> {
    const s = this.d.config.get().speech;
    const parakeet = this.d.speech.parakeetAvailable();
    const ready = (p: string): boolean => {
      const models = this.selectedModels(p);
      return models.length > 0 && models.every((m) => m.verified) && !!this.d.speech.whisperBinary() && (p !== "parakeet" || !!this.d.speech.parakeetBinary());
    };
    if (s.enabled && ready(s.provider) && !forced) {
      this.ok(`Local speech-to-text is ready (${s.provider}).`);
      this.report.add("already", `voice: ${s.provider}`);
      return true;
    }
    this.out("  Talk to Jarvis from your phone. Audio is transcribed on this computer and");
    this.out("  never leaves it.");
    const choices: Choice<"whisper" | "parakeet" | "skip">[] = [
      { value: "whisper", label: "Whisper", hint: "multilingual, including Turkish" },
      ...(parakeet ? [{ value: "parakeet" as const, label: "Parakeet Unified", hint: "English only, faster; Whisper stays as fallback" }] : []),
      { value: "skip", label: "Not now" },
    ];
    const def = s.provider === "parakeet" && parakeet ? "parakeet" : "whisper";
    const pick = await this.select("Local speech-to-text:", choices, def);
    if (pick === "skip") {
      this.report.add("skipped", "voice: jarvis setup --step voice");
      return false;
    }
    if (!s.enabled || s.provider !== pick) {
      this.updateConfig(`speech.provider = ${pick}`, (c) => {
        c.speech.enabled = true;
        c.speech.provider = pick;
      });
    }
    const missing = this.selectedModels(pick).filter((m) => !m.verified);
    let ok = true;
    if (missing.length) {
      const total = Math.round(missing.reduce((n, m) => n + m.bytes, 0) / MB);
      this.out(`  Models: ${missing.map((m) => m.id).join(", ")} (${total} MB from huggingface.co, checked against pinned sha256).`);
      if (await this.confirm("Download them now?", true)) {
        if (this.o.dryRun) this.note(`would run: jarvis speech download ${missing.map((m) => m.id).join(" ")}`);
        else {
          const code = await this.d.speech.download(missing.map((m) => m.id));
          if (code !== 0) {
            ok = false;
            this.fail("Download did not finish.");
            this.report.add("failed", `voice models: jarvis speech download ${missing.map((m) => m.id).join(" ")}`);
          }
        }
      } else {
        ok = false;
        this.report.add("skipped", `voice models: jarvis speech download ${missing.map((m) => m.id).join(" ")}`);
      }
    } else this.ok("Models are downloaded and verified.");

    if (!this.d.speech.whisperBinary()) {
      ok = false;
      const hint = this.installHint("whisper");
      this.warn("whisper-server not found.");
      if (hint.startsWith("brew ") && this.d.runner.which("brew") && !this.o.yes && (await this.confirm(`Run \`${hint}\` now?`, true))) {
        const r = await this.exec({ cmd: "brew", args: hint.split(" ").slice(1), write: true, inherit: true });
        if (r.code === 0) ok = true;
        else this.report.add("needs", `install whisper.cpp: ${hint}`);
      } else this.report.add("needs", `install whisper.cpp: ${hint}`);
    }
    if (pick === "parakeet" && !this.d.speech.parakeetBinary()) {
      ok = false;
      this.warn("transcribe-cli (transcribe.cpp) not found; Whisper is used until it is on PATH.");
      this.report.add("needs", "Parakeet: put transcribe-cli on PATH or set JARVIS_TRANSCRIBE_CLI");
    }
    this.report.add(ok ? "configured" : "needs", ok ? `voice: ${pick}` : "voice: check with jarvis speech status");
    return false;
  }

  /** First `backticked` command in a hint, split into argv (double quotes respected). */
  static commandFromHint(hint: string | undefined): string[] | null {
    const m = hint?.match(/`([^`]+)`/);
    if (!m) return null;
    const argv = [...m[1]!.matchAll(/"([^"]*)"|(\S+)/g)].map((x) => x[1] ?? x[2]!);
    return argv.length ? argv : null;
  }

  /** Speech out: the browser's voice (default), Kokoro-82M on Apple Silicon, or off. */
  private async speechOut(ask: boolean): Promise<void> {
    const tts = this.d.config.get().speech.tts;
    const kokoroHere = this.d.platform === "darwin" && this.d.arch === "arm64";
    if (!ask && tts.provider !== "kokoro-mlx") {
      this.ok(`Speech out: ${tts.provider === "off" ? "off" : "browser voice"}.`);
      return;
    }
    if (!ask && tts.provider === "kokoro-mlx") {
      const st = await this.d.tts.checkKokoro();
      if (st.ready) {
        this.ok(`Speech out: Kokoro (${tts.voice}).`);
        this.report.add("already", "speech out: Kokoro");
        return;
      }
    }
    const choices: Choice<"browser" | "kokoro-mlx" | "off">[] = [
      { value: "browser", label: "Browser voice", hint: "works everywhere, including Turkish" },
      ...(kokoroHere ? [{ value: "kokoro-mlx" as const, label: "Kokoro-82M on this Mac", hint: "English and 8 other languages, no Turkish" }] : []),
      { value: "off", label: "Off" },
    ];
    const def = tts.provider === "kokoro-mlx" && !kokoroHere ? "browser" : tts.provider;
    const pick = await this.select("Should Jarvis speak back?", choices, def);
    if (pick !== "kokoro-mlx") {
      if (pick !== tts.provider) {
        this.updateConfig(`speech.tts.provider = ${pick}`, (c) => {
          c.speech.tts.provider = pick;
        });
        this.report.add("configured", `speech out: ${pick === "off" ? "off" : "browser voice"}`);
      } else this.report.add("already", `speech out: ${pick === "off" ? "off" : "browser voice"}`);
      return;
    }
    this.note("Kokoro has no Turkish voice; Turkish replies use the browser voice.");
    let st = await this.d.tts.checkKokoro();
    const install = Jarvis_TTS_HINT_SAFE(SetupWizard.commandFromHint(st.hint));
    if (!st.ready && install && !this.o.yes) {
      this.warn(`Kokoro is not ready: ${st.detail ?? "not installed"}.`);
      if (await this.confirm(`Run \`${formatCommand(install[0]!, install.slice(1))}\` now?`, false)) {
        const bin = this.d.runner.which(install[0]!);
        const r = bin ? await this.exec({ cmd: bin, args: install.slice(1), write: true, inherit: true }) : { code: 127 };
        if (!bin) this.warn(`${install[0]} is not on PATH.`);
        if (r.code === 0 && !this.o.dryRun) st = await this.d.tts.checkKokoro();
      }
    }
    if (this.o.dryRun) this.note("would set speech.tts.provider = kokoro-mlx (voice bm_george)");
    else this.d.tts.enableKokoro({ voice: DEFAULT_TTS_VOICE });
    if (st.ready || this.o.dryRun) {
      if (!this.o.dryRun) this.ok("Kokoro is ready (voice bm_george).");
      this.report.add("configured", "speech out: Kokoro (bm_george)");
    } else {
      this.warn(`Kokoro is not ready yet: ${st.detail ?? "not installed"}. The browser voice is used until it is.`);
      if (st.hint) this.note(st.hint);
      this.report.add("needs", "Kokoro: install mlx-audio (see jarvis setup --step voice)");
    }
  }

  // ---------- 7. phone access (Tailscale serve, never funnel) ----------

  private async phone(forced: boolean): Promise<void> {
    const port = this.d.config.get().port;
    const serveArgs = ["serve", "--bg", String(port)];
    const ts = this.d.runner.which("tailscale");
    if (!ts) {
      this.warn("Tailscale is not installed. It gives your phone a private HTTPS address for Jarvis.");
      this.note(`Install: ${this.installHint("tailscale")}`);
      this.note("Then sign in on this computer and your phone, and run `jarvis setup --step phone`.");
      this.report.add("needs", `install Tailscale: ${this.installHint("tailscale")}`);
      return;
    }
    const st = await this.exec({ cmd: ts, args: ["status", "--json"], write: false, timeoutMs: 5000 });
    let dns: string | null = null;
    let running = false;
    try {
      const j = JSON.parse(st.stdout) as { BackendState?: string; Self?: { DNSName?: string } };
      running = j.BackendState === "Running";
      dns = j.Self?.DNSName?.replace(/\.$/, "") || null;
    } catch {
      running = false;
    }
    if (!running) {
      this.warn("Tailscale is installed but not signed in.");
      this.note(this.d.platform === "linux" ? "Run: sudo tailscale up   (run it yourself)" : "Open the Tailscale app and sign in, or run: tailscale up");
      this.report.add("needs", "sign in to Tailscale, then jarvis setup --step phone");
      return;
    }
    this.ok(`Tailscale: signed in${dns ? ` as ${dns}` : ""}.`);
    const serve = await this.exec({ cmd: ts, args: ["serve", "status", "--json"], write: false, timeoutMs: 5000 });
    if (/"AllowFunnel"\s*:\s*\{\s*"[^"]+"\s*:\s*true/.test(serve.stdout)) {
      this.fail("Tailscale Funnel is on for this machine, which can make it public.");
      this.note("Turn it off yourself: tailscale funnel reset   (Jarvis never turns Funnel on.)");
      this.report.add("needs", "turn off Tailscale Funnel: tailscale funnel reset");
    }
    const served = new RegExp(`(127\\.0\\.0\\.1|localhost):${port}\\b`).test(serve.stdout);
    const url = dns ? `https://${dns}` : "your tailnet address";
    if (served && !forced) {
      this.ok(`Jarvis is served inside your tailnet at ${url}.`);
      this.report.add("already", `phone access: ${url}`);
      return;
    }
    this.out(`  This publishes Jarvis at ${url}, reachable only from your own tailnet devices.`);
    this.out("  It does not use Funnel, so nothing is exposed to the public internet.");
    if (!(await this.confirm(`Run \`tailscale ${serveArgs.join(" ")}\` now?`, true))) {
      this.report.add("skipped", `phone access: tailscale ${serveArgs.join(" ")}`);
      return;
    }
    const r = await this.exec({ cmd: ts, args: serveArgs, write: true, inherit: true, timeoutMs: 60_000 });
    if (r.code === 0) {
      if (!this.o.dryRun) this.ok(`Served at ${url}.`);
      this.report.add("configured", `phone access: ${url}`);
    } else {
      this.fail(`tailscale serve exited with ${r.code}.`);
      if (this.d.platform === "linux") this.note("If it said access denied, run yourself: sudo tailscale set --operator=$USER, then jarvis setup --step phone");
      this.report.add("failed", `phone access: tailscale ${serveArgs.join(" ")}`);
    }
  }

  // ---------- 8. background service ----------

  private async service(forced: boolean): Promise<void> {
    const p = this.d.platform;
    if (p !== "darwin" && p !== "linux") {
      this.note("No login service on this platform yet. Run `jarvis start` in a terminal when you need it.");
      this.report.add("skipped", "background service: not available on this platform");
      return;
    }
    if (!this.d.jarvisPath) {
      this.warn("`jarvis` is not on PATH, so a service could not find it. Re-run the installer or add ~/.local/bin to PATH.");
      this.report.add("skipped", "background service: jarvis is not on PATH");
      return;
    }
    if (p === "linux") {
      const sc = this.d.runner.which("systemctl");
      const probe = sc ? await this.exec({ cmd: sc, args: ["--user", "show-environment"], write: false, timeoutMs: 5000 }) : null;
      if (!sc || !probe || probe.code !== 0) {
        this.note("No systemd user session here (common in WSL and containers). Run `jarvis start` in a terminal instead.");
        this.report.add("skipped", "background service: no systemd user session");
        return;
      }
    }
    const input = { jarvisPath: this.d.jarvisPath, nodePath: this.d.nodePath, home: this.d.home };
    const path = p === "darwin" ? launchAgentPath(this.d.home) : systemdUnitPath(this.d.home);
    const body = p === "darwin" ? renderLaunchAgent(input) : renderSystemdUnit(input);
    const existing = this.d.files.read(path);
    if (existing === body && !forced) {
      this.ok(`Jarvis starts at login (${this.tilde(path)}).`);
      this.serviceRunning = true;
      this.report.add("already", "background service");
      return;
    }
    if (existing !== null && existing !== body) this.note(`${this.tilde(path)} exists with different settings; it will be replaced.`);
    if (!(await this.confirm("Keep Jarvis running in the background and start it when you log in?", true))) {
      this.report.add("skipped", "background service: jarvis setup --step service");
      return;
    }
    this.writeFile(path, body);
    let code: number;
    if (p === "darwin") {
      const domain = `gui/${this.d.uid ?? 501}`;
      if (existing !== null) await this.exec({ cmd: "launchctl", args: ["bootout", `${domain}/${LAUNCH_AGENT_LABEL}`], write: true });
      code = (await this.exec({ cmd: "launchctl", args: ["bootstrap", domain, path], write: true })).code;
      if (code === 0 && !this.o.dryRun) this.note(`Logs: ${this.tilde(launchAgentLog(this.d.home))}`);
    } else {
      code = (await this.exec({ cmd: "systemctl", args: ["--user", "daemon-reload"], write: true })).code;
      if (code === 0) code = (await this.exec({ cmd: "systemctl", args: ["--user", "enable", "--now", "jarvis"], write: true })).code;
      if (code === 0 && existing !== null) code = (await this.exec({ cmd: "systemctl", args: ["--user", "restart", "jarvis"], write: true })).code;
      if (code === 0 && !this.o.dryRun) this.note("Logs: journalctl --user -u jarvis -f. To keep it running after logout: loginctl enable-linger");
    }
    if (code === 0) {
      this.serviceRunning = true;
      if (!this.o.dryRun) this.ok("Background service installed.");
      this.report.add("configured", "background service");
    } else {
      this.fail(`Service manager exited with ${code}.`);
      this.report.add("failed", "background service: jarvis setup --step service");
    }
  }

  // ---------- 9. pair ----------

  private async waitForDaemon(): Promise<boolean> {
    for (let t = 0; t < DAEMON_WAIT_MS; t += DAEMON_POLL_MS) {
      if (await this.d.daemonRunning()) return true;
      await this.d.sleep(DAEMON_POLL_MS);
    }
    return this.d.daemonRunning();
  }

  private async pair(): Promise<void> {
    let running = await this.d.daemonRunning();
    if (!running && this.serviceRunning && !this.o.dryRun) running = await this.waitForDaemon();
    if (!running) {
      const log = join(this.d.config.paths.home, "daemon.log");
      if (this.o.yes || !(await this.confirm(`Start Jarvis in the background now? (log: ${this.tilde(log)})`, true))) {
        this.report.add("skipped", "pairing: run `jarvis start`, then `jarvis pair`");
        return;
      }
      const { cmd, args } = this.d.jarvisCommand;
      await this.exec({ cmd, args: [...args, "start"], write: true, detachedLog: log });
      if (this.o.dryRun) {
        this.note("would show the pairing QR code");
        return;
      }
      running = await this.waitForDaemon();
      if (!running) {
        this.fail(`Jarvis did not start. See ${this.tilde(log)}.`);
        this.report.add("failed", "start: jarvis start (in a terminal) to see the error");
        return;
      }
      this.ok("Jarvis is running.");
    } else this.ok("Jarvis is running.");
    if (this.o.yes) {
      this.report.add("skipped", "pairing: run `jarvis pair` when your phone is ready");
      return;
    }
    this.out("  Pairing codes are single use and expire after 5 minutes.");
    if (!(await this.confirm("Show the pairing QR code now?", true))) {
      this.report.add("skipped", "pairing: jarvis pair");
      return;
    }
    if (this.o.dryRun) {
      this.note("would show the pairing QR code");
      return;
    }
    const code = await this.d.pair();
    this.report.add(code === 0 ? "configured" : "failed", code === 0 ? "pairing code shown" : "pairing: jarvis pair");
  }

  // ---------- 10. summary ----------

  private summary(): void {
    const r = this.report;
    this.out("");
    this.out(this.paint("bold", this.o.dryRun ? "Dry run finished. Nothing was changed." : `Setup finished${this.userName ? `, ${this.userName}` : ""}.`));
    const list = (title: string, xs: string[]): void => {
      if (!xs.length) return;
      this.out("");
      this.out(`${title}`);
      xs.forEach((x) => this.out(`  - ${x}`));
    };
    list(this.o.dryRun ? "Would configure:" : "Configured:", r.configured);
    list("Already set:", r.already);
    list("Skipped:", r.skipped);
    list("Failed:", r.failed);
    list("Needs you:", r.needs);
    this.out("");
    this.out("Next:");
    this.out("  jarvis doctor               check everything");
    this.out("  jarvis pair                 pair another phone");
    this.out("  jarvis setup --step <name>  re-run one step (" + WORK_STEPS.join(", ") + ")");
  }
}
