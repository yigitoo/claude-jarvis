import { defaultEmaPython, EMA_INSTALL_HINT } from "../speech/tts/ema.js";
import { basename, join, resolve } from "node:path";
import type { AgentInfo } from "@superskill/protocol";
import type { AuthHint } from "../agents/claude-detect.js";
import type { ConfigStore } from "../config/config.js";
import { ConfigError } from "../config/config.js";
import { UserNameSchema, type Config } from "../config/schema.js";
import type { Check } from "../cli/checks.js";
import type { CliIO } from "../cli/io.js";
import { PromptInterrupted, type Choice, type Prompter } from "../cli/prompt.js";
import { box, columns, formatElapsed, glyphs, mark, paint, startSpinner, stepHeader, type LiveOutput, type Spinner, type Style, type Tone } from "../cli/ui.js";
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
  pair: "Pairing",
  summary: "Summary",
};

export const NAME_MAX = 64;
const DEFAULT_TTS_VOICE = "bm_george";
/** transcribe.cpp, which runs Parakeet (speech/errors.ts PARAKEET_INSTALL_HINT). */
const PARAKEET_REPO = "https://github.com/anomalyco/transcribe.cpp";
/** Only package-manager installs from a hint are offered; anything else is printed, never run. */
const INSTALLERS = new Set(["uv", "pip", "pip3", "pipx", "brew"]);
function offerableInstall(argv: string[] | null): string[] | null {
  return argv && INSTALLERS.has(argv[0]!) ? argv : null;
}
const MB = 1024 * 1024;
const DAEMON_WAIT_MS = 15_000;
const DAEMON_POLL_MS = 500;

export type { Style } from "../cli/ui.js";

/** Bundle id of the Jarvis desktop app (apps/jarvis-desktop/src-tauri/tauri.conf.json). */
export const DESKTOP_BUNDLE_ID = "io.github.yigitoo.jarvis";
/** One-click pairing link the desktop app handles (src-tauri/src/deep_link.rs). */
export const desktopPairUrl = (code: string): string => `jarvis://pair/${encodeURIComponent(code)}`;

type Missing = "git" | "whisper" | "tailscale" | "uv" | "cmake";

/**
 * The Homebrew command that installs a missing tool here, or null when there is no safe
 * one (no Homebrew, or it would need sudo). Only these are ever offered; nothing else is run.
 */
export function brewInstallArgs(pkg: Missing, platform: NodeJS.Platform, hasBrew: boolean): string[] | null {
  if (!hasBrew || (platform !== "darwin" && platform !== "linux")) return null;
  if (pkg === "git") return ["install", "git"];
  if (pkg === "whisper") return ["install", "whisper-cpp"];
  if (pkg === "uv") return ["install", "uv"];
  if (pkg === "cmake") return ["install", "cmake"];
  // The Tailscale app is a cask (macOS only); on Linux tailscaled needs root, so it is printed, never run.
  return platform === "darwin" ? ["install", "--cask", "tailscale"] : null;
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
    /**
     * Downloads and verifies models (the `jarvis speech download` code path). Progress lines go to
     * `progress` when given (errors flagged), otherwise to the CLI output.
     */
    download(ids: string[], progress?: (line: string, isError?: boolean) => void): Promise<number>;
  };
  files: {
    exists(path: string): boolean;
    read(path: string): string | null;
    write(path: string, data: string): void;
  };
  sleep(ms: number): Promise<void>;
  /** The terminal, for spinners. Omitted or null: plain lines only (pipes, logs, tests). */
  live?: LiveOutput | null;
  /** Clock for elapsed times (default Date.now). */
  now?: () => number;
  /** Shown in the header. */
  version?: string;
  /** Asks the running daemon for a fresh single-use pairing code (desktop app pairing). */
  pairCode?(): Promise<{ code: string }>;
}

export interface SetupOptions {
  /** Take every default without asking. */
  yes: boolean;
  /** Show what would run; change nothing. */
  dryRun: boolean;
  /** Run only this step (and re-run it even when it is already done). */
  step?: StepName;
  /** With --yes: also run the offered Homebrew installs (never sudo, never another package manager). */
  installDeps?: boolean;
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

/** The next 2-3 commands worth running, most useful first. */
export function nextCommands(r: SetupReport, s: { dryRun: boolean; daemonRunning: boolean; paired: boolean }): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  if (s.dryRun) out.push(["jarvis setup", "do it for real"]);
  if (r.failed.length || r.needs.length) out.push(["jarvis doctor", "check what is still missing"]);
  if (!s.dryRun && !s.daemonRunning) out.push(["jarvis start", "start Jarvis in this terminal"]);
  out.push(s.paired ? ["jarvis pair", "pair another device"] : ["jarvis pair", "pair your phone"]);
  out.push(["jarvis setup --step <name>", "re-run one step"]);
  return out.slice(0, 3);
}

export class SetupWizard {
  readonly report = new SetupReport();
  private userName: string | null = null;
  private serviceRunning = false;
  private daemonUp = false;
  private paired = false;
  private phoneUrl: string | null = null;

  constructor(
    private readonly d: SetupDeps,
    private readonly o: SetupOptions,
  ) {}

  // ---------- output ----------

  private paint(kind: Tone, s: string): string {
    return paint(this.d.style, kind, s);
  }
  private mark(kind: "ok" | "warn" | "fail" | "skip"): string {
    return mark(this.d.style, kind);
  }
  private now(): number {
    return (this.d.now ?? Date.now)();
  }
  private spinner(label: string, start?: string): Spinner {
    return startSpinner({ label, style: this.d.style, live: this.d.live ?? null, out: (l) => this.out(l), now: this.d.now, indent: "    ", start });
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
  /** A paragraph of plain explanation under a step header. */
  private say(s: string): void {
    this.out(`  ${s}`);
  }
  private tilde(p: string): string {
    return p === this.d.home || p.startsWith(this.d.home + "/") ? `~${p.slice(this.d.home.length)}` : p;
  }

  // ---------- questions (logged when answered by default) ----------

  /** How a question answered by --yes is shown: `? Question → answer`. */
  private answered(q: string, a: string): void {
    this.out(`  ${this.paint("dim", "?")} ${q} ${this.paint("dim", glyphs(this.d.style).arrow)} ${a} ${this.paint("dim", "(default)")}`);
  }

  private async text(q: string, def?: string): Promise<string> {
    if (this.o.yes) {
      this.answered(q, def || "(none)");
      return def ?? "";
    }
    return this.d.prompt.text(q, def);
  }
  private async confirm(q: string, def: boolean): Promise<boolean> {
    if (this.o.yes) {
      this.answered(q, def ? "yes" : "no");
      return def;
    }
    return this.d.prompt.confirm(q, def);
  }
  private async select<T extends string>(q: string, choices: readonly Choice<T>[], def: T): Promise<T> {
    if (this.o.yes) {
      this.answered(q, choices.find((c) => c.value === def)?.label ?? def);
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
    if (!spec.write) return this.d.runner.run(spec);
    this.report.commands.push(spec);
    if (this.o.dryRun) {
      this.out(`    ${this.paint("cyan", "would run:")} ${shown}`);
      return { code: 0, stdout: "", stderr: "" };
    }
    // Commands that print (installers) get the terminal; quiet ones get a spinner on a TTY.
    if (spec.inherit || spec.detachedLog || !this.d.live) {
      this.out(`    ${this.paint("cyan", "$")} ${shown}`);
      return this.d.runner.run(spec);
    }
    const sp = this.spinner(shown);
    const r = await this.d.runner.run(spec);
    sp.stop(`    ${this.paint("cyan", "$")} ${shown} ${this.paint("dim", formatElapsed(sp.elapsedMs()))}`);
    return r;
  }

  /**
   * Offers a Homebrew install for a missing tool and runs it after a yes (or with --yes
   * --install-deps). Returns true when it ran and exited 0 (or would, in --dry-run).
   */
  private async offerInstall(pkg: Missing, what: string): Promise<boolean> {
    const brew = this.d.runner.which("brew");
    const args = brewInstallArgs(pkg, this.d.platform, !!brew);
    if (!brew || !args) return false;
    const shown = formatCommand("brew", args);
    let go: boolean;
    if (this.o.yes) {
      go = this.o.installDeps === true;
      this.out(`  ${this.paint("dim", "?")} Install ${what} with \`${shown}\`? ${this.paint("dim", glyphs(this.d.style).arrow)} ${go ? "yes (--install-deps)" : `no ${this.paint("dim", "(--yes installs nothing; add --install-deps to allow)")}`}`);
    } else go = await this.d.prompt.confirm(`Install ${what} now? This runs \`${shown}\`.`, true);
    if (!go) return false;
    const t0 = this.now();
    const r = await this.exec({ cmd: brew, args, write: true, inherit: true, timeoutMs: 30 * 60_000 });
    if (this.o.dryRun) return true;
    if (r.code === 0) this.ok(`Installed ${what} ${this.paint("dim", `(${formatElapsed(this.now() - t0)})`)}`);
    else this.fail(`\`${shown}\` exited with ${r.code}.`);
    return r.code === 0;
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
        if (s !== "welcome" && s !== "summary") {
          this.out("");
          this.out(stepHeader(this.d.style, WORK_STEPS.indexOf(s) + 1, WORK_STEPS.length, TITLES[s]));
        }
        await this.runStep(s, only === s);
      }
      if (only && only !== "summary") this.summary();
    } catch (err) {
      if (err instanceof PromptInterrupted) {
        this.out("");
        this.out(`${this.mark("skip")} Setup stopped. Steps already finished are kept.`);
        this.out(`  Run \`jarvis setup\` to continue; finished steps are skipped.`);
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
    const g = glyphs(this.d.style);
    const version = this.d.version ? ` ${this.paint("dim", `${g.sep} v${this.d.version}`)}` : "";
    this.out(`${this.paint("bold", "Jarvis setup")}${version}`);
    this.out(`${WORK_STEPS.length} short steps: your name, a coding agent, project folders, voice,`);
    this.out("phone access over Tailscale, a background service and pairing.");
    this.out(this.paint("dim", "Finished steps are skipped and every command is shown before it runs."));
    if (this.o.dryRun) this.out(this.paint("yellow", "Dry run: nothing will be changed."));
    if (this.o.yes) this.out(this.paint("dim", `Using the default for every question (--yes)${this.o.installDeps ? "; Homebrew installs allowed (--install-deps)" : ""}.`));
    this.out(this.paint("dim", "Ctrl-C stops at any point; run `jarvis setup` to pick up where you left off."));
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
    if (this.d.runner.which("git")) {
      this.ok("git: found");
      return;
    }
    this.warn("git: not found. Jarvis uses it to suggest project folders and show changes.");
    if ((await this.offerInstall("git", "git")) && (this.o.dryRun || this.d.runner.which("git"))) {
      if (!this.o.dryRun) this.report.add("configured", "git (Homebrew)");
      return;
    }
    this.note(`Install: ${this.installHint("git")}`);
    this.report.add("needs", `install git: ${this.installHint("git")}`);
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
    this.say("Jarvis only works inside folders you allow here. Add more later with");
    this.say("`jarvis workspace add <path>`.");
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
    this.say("The superskill skills teach Claude Code how to plan, build, review and ship.");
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
    this.say("Talk to Jarvis from your phone. Audio is transcribed on this computer and");
    this.say("never leaves it.");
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
      this.say(`Models: ${missing.map((m) => m.id).join(", ")}`);
      this.note(`${total} MB from huggingface.co, checked against pinned sha256.`);
      if (await this.confirm(`Download them now (${total} MB)?`, true)) {
        if (this.o.dryRun) this.out(`    ${this.paint("cyan", "would run:")} jarvis speech download ${missing.map((m) => m.id).join(" ")}`);
        else {
          const label = `Downloading ${total} MB of speech models`;
          const sp = this.spinner(label, `  ${this.paint("dim", glyphs(this.d.style).dot)} ${label}...`);
          const code = await this.d.speech.download(
            missing.map((m) => m.id),
            (line, isError) => (isError ? sp.log(`  ${this.mark("fail")} ${line}`) : sp.update(`${label} ${this.paint("dim", glyphs(this.d.style).sep)} ${line}`)),
          );
          const took = this.paint("dim", `(${formatElapsed(sp.elapsedMs())})`);
          if (code !== 0) {
            ok = false;
            sp.stop(`  ${this.mark("fail")} Download did not finish ${took}`);
            this.report.add("failed", `voice models: jarvis speech download ${missing.map((m) => m.id).join(" ")}`);
          } else sp.stop(`  ${this.mark("ok")} Downloaded and verified ${missing.length} model${missing.length === 1 ? "" : "s"} ${took}`);
        }
      } else {
        ok = false;
        this.report.add("skipped", `voice models: jarvis speech download ${missing.map((m) => m.id).join(" ")}`);
      }
    } else this.ok("Models are downloaded and verified.");

    if (!this.d.speech.whisperBinary()) {
      const hint = this.installHint("whisper");
      this.warn("whisper-server (whisper.cpp) not found; it runs the speech models.");
      const installed = await this.offerInstall("whisper", "whisper.cpp");
      // In --dry-run nothing was installed, so the summary still lists it.
      if (!installed || this.o.dryRun || !this.d.speech.whisperBinary()) {
        ok = false;
        if (!installed) this.note(`Install: ${hint}`);
        this.report.add("needs", `install whisper.cpp: ${hint}`);
      }
    }
    if (pick === "parakeet" && !this.d.speech.parakeetBinary() && !(await this.buildParakeet())) {
      ok = false;
      this.warn("transcribe-cli (transcribe.cpp) not found; Whisper is used until it is on PATH.");
      this.report.add("needs", "Parakeet: jarvis setup --step voice builds transcribe.cpp (needs git and cmake)");
    }
    this.report.add(ok ? "configured" : "needs", ok ? `voice: ${pick}` : "voice: check with jarvis speech status");
    return false;
  }

  /**
   * Parakeet runs on transcribe.cpp, which has no package: clone it into ~/.jarvis/tools, build
   * it with CMake and point speech.parakeet.binaryPath at the CLI. Asked first; under --yes only
   * with --install-deps. cmake comes from Homebrew when missing. True when the CLI is there.
   */
  private async buildParakeet(): Promise<boolean> {
    const git = this.d.runner.which("git");
    if (!git) return false;
    const go = this.o.yes
      ? this.o.installDeps === true
      : await this.confirm(`Build transcribe.cpp for Parakeet now (${PARAKEET_REPO}, a few minutes)?`, true);
    if (!go) return false;
    if (!this.d.runner.which("cmake")) await this.offerInstall("cmake", "CMake");
    const cmake = this.d.runner.which("cmake");
    if (!cmake) {
      this.warn("CMake is needed to build transcribe.cpp (brew install cmake).");
      return false;
    }
    const dir = join(this.d.home, ".jarvis", "tools", "transcribe.cpp");
    const cli = join(dir, "build", "bin", "transcribe-cli");
    const steps: RunSpec[] = [
      ...(this.d.files.read(join(dir, "CMakeLists.txt")) === null ? [{ cmd: git, args: ["clone", "--depth", "1", PARAKEET_REPO, dir], write: true, inherit: true, timeoutMs: 10 * 60_000 }] : []),
      // Only the CLI: the tests would double the build time and Jarvis never runs them.
      { cmd: cmake, args: ["-S", dir, "-B", join(dir, "build"), "-DCMAKE_BUILD_TYPE=Release", "-DTRANSCRIBE_BUILD_TESTS=OFF"], write: true, inherit: true, timeoutMs: 10 * 60_000 },
      { cmd: cmake, args: ["--build", join(dir, "build"), "--config", "Release", "--target", "transcribe-cli", "-j"], write: true, inherit: true, timeoutMs: 30 * 60_000 },
    ];
    for (const spec of steps) {
      const r = await this.exec(spec);
      if (r.code !== 0 && !this.o.dryRun) {
        this.fail(`\`${formatCommand(spec.cmd, spec.args)}\` exited with ${r.code}.`);
        return false;
      }
    }
    this.updateConfig(`speech.parakeet.binaryPath = ${this.tilde(cli)}`, (c) => {
      c.speech.parakeet.binaryPath = cli;
    });
    if (this.o.dryRun) return true;
    const found = !!this.d.speech.parakeetBinary();
    if (found) this.ok(`Built transcribe.cpp (${this.tilde(cli)})`);
    return found;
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
    // Jarvis's own voice is the default where it runs; the browser voice still covers Turkish.
    const def = tts.provider === "off" ? "off" : kokoroHere ? "kokoro-mlx" : "browser";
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
    let st = await this.d.tts.checkKokoro();
    const install = offerableInstall(SetupWizard.commandFromHint(st.hint));
    if (!st.ready && install && (!this.o.yes || this.o.installDeps)) {
      this.warn(`Kokoro is not ready: ${st.detail ?? "not installed"}.`);
      const shown = formatCommand(install[0]!, install.slice(1));
      const go = this.o.yes ? true : await this.confirm(`Install Kokoro now? This runs \`${shown}\`.`, true);
      // uv itself comes from Homebrew when it is missing.
      if (go && install[0] === "uv" && !this.d.runner.which("uv")) await this.offerInstall("uv", "uv (Python tool installer)");
      if (go) {
        const bin = this.d.runner.which(install[0]!);
        const r = bin ? await this.exec({ cmd: bin, args: install.slice(1), write: true, inherit: true, timeoutMs: 30 * 60_000 }) : { code: 127 };
        if (!bin) this.warn(`${install[0]} is not on PATH.`);
        if (r.code === 0 && !this.o.dryRun) st = await this.d.tts.checkKokoro();
      }
    }
    // Installed but the weights are missing: fetch them now, or the first reply waits for 330 MB.
    const fetch = SetupWizard.commandFromHint(st.hint);
    if (!st.ready && fetch?.[0] === "mlx_audio.tts.generate" && (!this.o.yes || this.o.installDeps)) {
      const go = this.o.yes ? true : await this.confirm("Download Kokoro's voice model now (about 330 MB)?", true);
      const bin = go ? this.d.runner.which(fetch[0]) : null;
      if (go && !bin) this.warn(`${fetch[0]} is not on PATH.`);
      if (bin) {
        const r = await this.exec({ cmd: bin, args: fetch.slice(1), write: true, inherit: true, timeoutMs: 30 * 60_000 });
        if (r.code === 0 && !this.o.dryRun) st = await this.d.tts.checkKokoro();
      }
    }
    if (this.o.dryRun) this.note("would set speech.tts.provider = kokoro-mlx (voice bm_george)");
    else this.d.tts.enableKokoro({ voice: DEFAULT_TTS_VOICE });
    if (st.ready || this.o.dryRun) {
      if (!this.o.dryRun) this.ok("Kokoro is ready (voice bm_george).");
      this.report.add("configured", "speech out: Kokoro (bm_george)");
      await this.turkishVoice();
    } else {
      this.warn(`Kokoro is not ready yet: ${st.detail ?? "not installed"}. The browser voice is used until it is.`);
      if (st.hint) this.note(st.hint);
      this.report.add("needs", "Kokoro: install mlx-audio (see jarvis setup --step voice)");
    }
  }

  /** Kokoro has no Turkish: EMA Lightning (8.6M params, CPU) in its own venv speaks Turkish replies. */
  private async turkishVoice(): Promise<void> {
    const python = defaultEmaPython(this.d.home);
    if (this.d.files.exists(python)) {
      this.ok("Turkish voice: EMA Lightning.");
      this.report.add("already", "Turkish voice: EMA Lightning");
      return;
    }
    if (this.o.yes && !this.o.installDeps) {
      this.report.add("needs", `Turkish voice: ${EMA_INSTALL_HINT}`);
      return;
    }
    const go = this.o.yes ? true : await this.confirm("Install Jarvis's Turkish voice (EMA Lightning, about 1 GB with PyTorch)?", true);
    if (!go) {
      this.note("Turkish replies use the browser voice.");
      return;
    }
    if (!this.d.runner.which("uv")) await this.offerInstall("uv", "uv (Python tool installer)");
    const uv = this.d.runner.which("uv");
    if (!uv) {
      this.warn("uv is not on PATH; Turkish replies use the browser voice.");
      return;
    }
    const venv = join(this.d.home, ".jarvis", "tts-tr");
    const a = await this.exec({ cmd: uv, args: ["venv", venv, "--python", "3.12"], write: true, inherit: true, timeoutMs: 10 * 60_000 });
    const b = a.code === 0 ? await this.exec({ cmd: uv, args: ["pip", "install", "--python", python, "ema-lightning"], write: true, inherit: true, timeoutMs: 30 * 60_000 }) : a;
    if (b.code === 0) {
      this.ok("Turkish voice installed (EMA Lightning; its weights download on the first Turkish reply).");
      this.report.add("configured", "Turkish voice: EMA Lightning");
    } else {
      this.warn("Could not install the Turkish voice; Turkish replies use the browser voice.");
      this.report.add("needs", `Turkish voice: ${EMA_INSTALL_HINT}`);
    }
  }

  // ---------- 7. phone access (Tailscale serve, never funnel) ----------

  private async phone(forced: boolean): Promise<void> {
    const port = this.d.config.get().port;
    const serveArgs = ["serve", "--bg", String(port)];
    let ts = this.d.runner.which("tailscale");
    if (!ts) {
      this.warn("Tailscale is not installed. It gives your phone a private HTTPS address for Jarvis.");
      const installed = await this.offerInstall("tailscale", "Tailscale");
      if (installed && !this.o.dryRun) ts = this.d.runner.which("tailscale");
      if (!ts) {
        if (installed) {
          this.note("Open Tailscale, sign in on this computer and your phone, then run `jarvis setup --step phone`.");
          this.report.add("needs", "open Tailscale and sign in, then jarvis setup --step phone");
        } else {
          this.note(`Install: ${this.installHint("tailscale")}`);
          this.note("Then sign in on this computer and your phone, and run `jarvis setup --step phone`.");
          this.report.add("needs", `install Tailscale: ${this.installHint("tailscale")}`);
        }
        return;
      }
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
      if (dns) this.phoneUrl = url;
      this.report.add("already", `phone access: ${url}`);
      return;
    }
    this.say(`This publishes Jarvis at ${url}, reachable only from your own tailnet devices.`);
    this.say("It does not use Funnel, so nothing is exposed to the public internet.");
    if (!(await this.confirm(`Run \`tailscale ${serveArgs.join(" ")}\` now?`, true))) {
      this.report.add("skipped", `phone access: tailscale ${serveArgs.join(" ")}`);
      return;
    }
    const r = await this.exec({ cmd: ts, args: serveArgs, write: true, inherit: true, timeoutMs: 60_000 });
    if (r.code === 0) {
      if (!this.o.dryRun) {
        this.ok(`Served at ${url}.`);
        if (dns) this.phoneUrl = url;
      }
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

  /** Where the Jarvis desktop app is installed (macOS bundle, or the jarvis:// handler on Linux), or null. */
  async findDesktopApp(): Promise<string | null> {
    if (this.d.platform === "darwin") {
      for (const dir of ["/Applications", join(this.d.home, "Applications")]) {
        const app = join(dir, "Jarvis.app");
        if (this.d.files.read(join(app, "Contents", "Info.plist"))?.includes(DESKTOP_BUNDLE_ID)) return app;
      }
      const mdfind = this.d.runner.which("mdfind");
      if (!mdfind) return null;
      const r = await this.d.runner.run({ cmd: mdfind, args: [`kMDItemCFBundleIdentifier == '${DESKTOP_BUNDLE_ID}'`], write: false, timeoutMs: 3000 });
      return r.code === 0 ? r.stdout.split("\n").map((l) => l.trim()).find((l) => l.endsWith(".app")) ?? null : null;
    }
    if (this.d.platform === "linux") {
      const xdg = this.d.runner.which("xdg-mime");
      if (!xdg || !this.d.runner.which("xdg-open")) return null;
      const r = await this.d.runner.run({ cmd: xdg, args: ["query", "default", "x-scheme-handler/jarvis"], write: false, timeoutMs: 3000 });
      return r.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
    }
    return null;
  }

  private async pairDesktop(app: string): Promise<void> {
    this.say(`The Jarvis desktop app is installed (${this.tilde(app)}).`);
    if (!(await this.confirm("Pair the desktop app with this computer too?", true))) {
      this.report.add("skipped", "desktop app: run `jarvis pair` and open the jarvis:// link it prints");
      return;
    }
    const opener = this.d.platform === "darwin" ? "open" : "xdg-open";
    if (this.o.dryRun || !this.d.pairCode) {
      if (this.o.dryRun) this.out(`    ${this.paint("cyan", "would run:")} ${opener} jarvis://pair/<code>`);
      else this.report.add("skipped", "desktop app: run `jarvis pair` and open the jarvis:// link it prints");
      return;
    }
    let code: string;
    try {
      code = (await this.d.pairCode()).code;
    } catch (err) {
      this.fail(`Could not get a pairing code: ${err instanceof Error ? err.message : String(err)}`);
      this.report.add("failed", "desktop app: jarvis pair");
      return;
    }
    const r = await this.exec({ cmd: this.d.runner.which(opener) ?? opener, args: [desktopPairUrl(code)], write: true, timeoutMs: 10_000 });
    if (r.code === 0) {
      this.ok("Sent a pairing link to the desktop app. Confirm it there.");
      this.report.add("configured", "desktop app: pairing link opened (confirm in the app)");
    } else {
      this.fail(`${opener} exited with ${r.code}.`);
      this.report.add("failed", "desktop app: jarvis pair, then open the jarvis:// link it prints");
    }
  }

  private async pair(): Promise<void> {
    let running = await this.d.daemonRunning();
    if (!running && this.serviceRunning && !this.o.dryRun) {
      const sp = this.spinner("Waiting for Jarvis to start");
      running = await this.waitForDaemon();
      sp.stop();
    }
    if (!running) {
      const log = join(this.d.config.paths.home, "daemon.log");
      if (this.o.yes || !(await this.confirm(`Start Jarvis in the background now? (log: ${this.tilde(log)})`, true))) {
        this.out(`  ${this.mark("skip")} Jarvis is not running, so pairing waits. Run \`jarvis start\`, then \`jarvis pair\`.`);
        this.report.add("skipped", "pairing: run `jarvis start`, then `jarvis pair`");
        return;
      }
      const { cmd, args } = this.d.jarvisCommand;
      await this.exec({ cmd, args: [...args, "start"], write: true, detachedLog: log });
      if (this.o.dryRun) {
        this.note("would show the pairing QR code");
        return;
      }
      const sp = this.spinner("Starting Jarvis");
      running = await this.waitForDaemon();
      sp.stop();
      if (!running) {
        this.fail(`Jarvis did not start. See ${this.tilde(log)}.`);
        this.report.add("failed", "start: jarvis start (in a terminal) to see the error");
        return;
      }
    }
    this.daemonUp = true;
    this.ok("Jarvis is running.");
    if (this.o.yes) {
      this.out(`  ${this.mark("skip")} Pairing needs you at the screen; run \`jarvis pair\` when your phone is ready.`);
      this.report.add("skipped", "pairing: run `jarvis pair` when your phone is ready");
      return;
    }
    const app = await this.findDesktopApp();
    if (app) await this.pairDesktop(app);
    this.say("Pairing codes are single use and expire after 5 minutes.");
    if (!(await this.confirm("Show the QR code for your phone now?", true))) {
      this.report.add("skipped", "pairing: jarvis pair");
      return;
    }
    if (this.o.dryRun) {
      this.note("would show the pairing QR code");
      return;
    }
    const code = await this.d.pair();
    if (code === 0) this.paired = true;
    this.report.add(code === 0 ? "configured" : "failed", code === 0 ? "phone pairing code shown" : "pairing: jarvis pair");
  }

  // ---------- 10. summary ----------

  /** The closing panel: what was done, what needs you, and the next commands. */
  summaryLines(): string[] {
    const r = this.report;
    const st = this.d.style;
    const dim = (s: string): string => this.paint("dim", s);
    const lines: string[] = [];
    const title = this.o.dryRun
      ? "Dry run finished. Nothing was changed."
      : r.failed.length
        ? `Setup finished with ${r.failed.length} problem${r.failed.length === 1 ? "" : "s"}${this.userName ? `, ${this.userName}` : ""}.`
        : `Setup finished${this.userName ? `, ${this.userName}` : ""}.`;
    lines.push(this.paint("bold", title));
    const section = (heading: string, xs: string[], m: string, tone?: Tone): void => {
      if (!xs.length) return;
      lines.push("");
      lines.push(tone ? this.paint(tone, heading) : this.paint("bold", heading));
      for (const x of xs) lines.push(`  ${m} ${x}`);
    };
    section(this.o.dryRun ? "Would configure:" : "Configured:", r.configured, this.o.dryRun ? dim(glyphs(st).dot) : mark(st, "ok"));
    section("Already set:", r.already, mark(st, "ok"));
    section("Failed:", r.failed, mark(st, "fail"), "red");
    section("Needs you:", r.needs, mark(st, "warn"), "yellow");
    section("Skipped:", r.skipped, mark(st, "skip"));
    if (this.phoneUrl) {
      lines.push("");
      lines.push(`${this.paint("bold", "On your phone:")} ${this.paint("cyan", this.phoneUrl)}`);
    }
    lines.push("");
    lines.push(this.paint("bold", "Next:"));
    const next = nextCommands(r, { dryRun: this.o.dryRun, daemonRunning: this.daemonUp || this.serviceRunning, paired: this.paired });
    for (const l of columns(next.map(([c, why]) => [this.paint("cyan", c), dim(why)] as const))) lines.push(`  ${l}`);
    if (next.some(([c]) => c.includes("--step"))) lines.push(dim(`  Steps: ${WORK_STEPS.join(", ")}`));
    return lines;
  }

  private summary(): void {
    this.out("");
    for (const l of box(this.d.style, this.summaryLines())) this.out(l);
  }
}
