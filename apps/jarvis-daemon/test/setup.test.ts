import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentInfo } from "@superskill/protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseSetupArgs } from "../src/cli/commands/setup.js";
import type { CliIO } from "../src/cli/io.js";
import { UsageError } from "../src/cli/io.js";
import { formatChoices, parseAnswer, PromptInterrupted, type Choice, type Prompter } from "../src/cli/prompt.js";
import { box, columns, formatElapsed, startSpinner, stepHeader, stripAnsi, visibleWidth, wrap } from "../src/cli/ui.js";
import { ConfigStore } from "../src/config/config.js";
import { KOKORO_INSTALL_HINT, SPACY_EN_MODEL } from "../src/speech/tts/errors.js";
import { assertAllowed, ForbiddenCommandError, formatCommand, processRunner, type RunResult, type RunSpec, type Runner } from "../src/setup/runner.js";
import { launchAgentPath, renderLaunchAgent, renderSystemdUnit, systemdUnitPath } from "../src/setup/service.js";
import { brewInstallArgs, DESKTOP_BUNDLE_ID, nextCommands, SetupReport, SetupWizard, type SetupDeps, type SetupOptions, type SpeechModelInfo } from "../src/setup/wizard.js";
import { tmpDir } from "./helpers.js";

// ---------- fakes ----------

class FakeRunner implements Runner {
  readonly calls: RunSpec[] = [];
  constructor(
    readonly bins: Record<string, string | null>,
    readonly replies: Record<string, Partial<RunResult>> = {},
  ) {}
  which(cmd: string): string | null {
    return this.bins[cmd] ?? null;
  }
  async run(spec: RunSpec): Promise<RunResult> {
    assertAllowed(spec);
    this.calls.push(spec);
    const key = [spec.cmd.split("/").pop(), ...spec.args].join(" ");
    const hit = Object.entries(this.replies).find(([k]) => key === k || key.startsWith(k + " "));
    return { code: 0, stdout: "", stderr: "", ...(hit?.[1] ?? {}) };
  }
  writes(): string[] {
    return this.calls.filter((c) => c.write).map((c) => [c.cmd.split("/").pop(), ...c.args].join(" "));
  }
}

/** Answers questions from a script, in order; an unexpected question fails the test. */
class ScriptedPrompter implements Prompter {
  readonly asked: string[] = [];
  constructor(private readonly answers: Array<string | boolean | Error>) {}
  private next(q: string): string | boolean {
    this.asked.push(q);
    if (!this.answers.length) throw new Error(`unexpected question: ${q}`);
    const a = this.answers.shift()!;
    if (a instanceof Error) throw a;
    return a;
  }
  async text(q: string, def?: string): Promise<string> {
    const a = this.next(q);
    return a === "" ? (def ?? "") : String(a);
  }
  async confirm(q: string, def: boolean): Promise<boolean> {
    const a = this.next(q);
    return a === "" ? def : a === true || a === "y";
  }
  async select<T extends string>(q: string, choices: readonly Choice<T>[], def: T): Promise<T> {
    const a = String(this.next(q));
    return a === "" ? def : (parseAnswer.select(a, choices, def) ?? def);
  }
  close(): void {}
}

class NoQuestions extends ScriptedPrompter {
  constructor() {
    super([]);
  }
}

function captureIO(): CliIO & { lines: string[]; text: () => string } {
  const lines: string[] = [];
  return { lines, out: (l = "") => lines.push(l), err: (l) => lines.push(l), stdin: async () => "", text: () => lines.join("\n") };
}

const AGENTS: AgentInfo[] = [
  { id: "claude-code", name: "Claude Code", available: true, detail: "bundled", supportsApprovals: true, supportsResume: true, isDefault: true },
  { id: "codex", name: "Codex", available: true, detail: "/usr/bin/codex", supportsApprovals: false, supportsResume: true, isDefault: false },
  { id: "gemini", name: "Gemini CLI", available: false, detail: "not found", supportsApprovals: false, supportsResume: false, isDefault: false },
] as AgentInfo[];

const TS_RUNNING = JSON.stringify({ BackendState: "Running", Self: { DNSName: "box.tail123.ts.net." } });
const SERVED = JSON.stringify({ Web: { "box.tail123.ts.net:443": { Handlers: { "/": { Proxy: "http://127.0.0.1:7777" } } } } });

interface World {
  deps: SetupDeps;
  runner: FakeRunner;
  io: ReturnType<typeof captureIO>;
  config: ConfigStore;
  written: Map<string, string>;
  downloads: string[][];
  paired: number;
  daemon: { running: boolean };
  models: SpeechModelInfo[];
  kokoro: { ready: boolean; detail?: string; hint?: string; enabled: Array<{ voice?: string }> };
}

let tmp: { dir: string; cleanup: () => void };
beforeEach(() => {
  tmp = tmpDir("jarvis-setup-");
});
afterEach(() => tmp.cleanup());

function world(o: { prompt?: Prompter; platform?: NodeJS.Platform; arch?: string; bins?: Record<string, string | null>; replies?: Record<string, Partial<RunResult>>; parakeet?: boolean; signedIn?: boolean | null } = {}): World {
  const home = join(tmp.dir, "home");
  const project = join(home, "code", "app");
  mkdirSync(join(project, ".git"), { recursive: true });
  mkdirSync(join(home, "app"), { recursive: true });
  writeFileSync(join(home, "app", "install.sh"), "#!/bin/sh\n");
  const config = new ConfigStore(join(home, ".jarvis"));
  config.init();
  const io = captureIO();
  const runner = new FakeRunner(
    { git: "/usr/bin/git", bash: "/bin/bash", tailscale: "/usr/bin/tailscale", systemctl: "/usr/bin/systemctl", ...(o.bins ?? {}) },
    { "git -C": { stdout: `${project}\n` }, "git config": { stdout: "Ada Lovelace\n" }, "tailscale status --json": { stdout: TS_RUNNING }, "tailscale serve status --json": { stdout: "{}" }, ...(o.replies ?? {}) },
  );
  const w: World = {
    runner,
    io,
    config,
    written: new Map(),
    downloads: [],
    paired: 0,
    daemon: { running: false },
    models: [
      { id: "large-v3-turbo-q5_0", kind: "whisper", bytes: 574 * 1024 * 1024, verified: false },
      { id: "silero-v5.1.2", kind: "vad", bytes: 1024 * 1024, verified: false },
      { id: "parakeet-unified-en-q8_0", kind: "parakeet", bytes: 731 * 1024 * 1024, verified: false },
    ],
    kokoro: { ready: false, detail: "mlx-audio not found", hint: 'Install mlx-audio: `uv tool install --prerelease=allow "mlx-audio[server]" --with "misaki[en]" --with "spacy<4"` (or pip).', enabled: [] },
    deps: undefined as unknown as SetupDeps,
  };
  const files = new Map<string, string>();
  w.written = files;
  w.deps = {
    io,
    config,
    prompt: o.prompt ?? new NoQuestions(),
    runner,
    platform: o.platform ?? "linux",
    env: { USER: "ada" },
    home,
    cwd: project,
    uid: 501,
    nodePath: "/opt/node/bin/node",
    jarvisPath: join(home, ".local", "bin", "jarvis"),
    jarvisCommand: { cmd: join(home, ".local", "bin", "jarvis"), args: [] },
    repoRoot: join(home, "app"),
    style: { color: false, unicode: true },
    prerequisites: () => [{ level: "ok", label: "Node.js", detail: "22.0.0" }],
    detectAgents: async () => AGENTS,
    claudeAuth: () => (o.signedIn === undefined || o.signedIn ? { signedIn: true, detail: "Claude Code credentials found" } : { signedIn: null, detail: "none" }),
    daemonRunning: async () => w.daemon.running,
    pair: async () => {
      w.paired++;
      return 0;
    },
    arch: o.arch ?? "x64",
    tts: {
      checkKokoro: async () => ({ ...w.kokoro }),
      enableKokoro: (choice) => {
        w.kokoro.enabled.push(choice);
        config.update((c) => void (c.speech.tts.provider = "kokoro-mlx"));
      },
    },
    speech: {
      parakeetAvailable: () => o.parakeet ?? true,
      models: () => w.models,
      whisperBinary: () => "/opt/homebrew/bin/whisper-server",
      parakeetBinary: () => null,
      download: async (ids) => {
        w.downloads.push(ids);
        for (const m of w.models) if (ids.includes(m.id)) m.verified = true;
        return 0;
      },
    },
    files: {
      exists: (p) => files.has(p) || existsReal(p),
      read: (p) => files.get(p) ?? null,
      write: (p, data) => void files.set(p, data),
    },
    sleep: async () => {
      w.daemon.running = true;
    },
  };
  return w;
}

function existsReal(p: string): boolean {
  try {
    readFileSync(p);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EISDIR";
  }
}

const run = (w: World, o: Partial<SetupOptions> = {}): Promise<number> => new SetupWizard(w.deps, { yes: false, dryRun: false, ...o }).run();
const noFunnel = (w: World): void => expect(w.runner.calls.some((c) => c.args.some((a) => /funnel/i.test(a)))).toBe(false);

// ---------- tests ----------

describe("jarvis setup: interactive happy path", () => {
  it("asks each question in order and configures everything", async () => {
    const prompt = new ScriptedPrompter([
      "Ada", // name
      "2", // default agent: Codex
      "", // workspace: accept the git repo suggestion
      "", // another? finish
      true, // skill pack
      true, // subagents
      "1", // voice: whisper
      true, // download
      "", // speak back: browser voice (default)
      true, // tailscale serve
      true, // service
      true, // show QR
    ]);
    const w = world({ prompt });
    expect(await run(w)).toBe(0);

    const cfg = w.config.get();
    expect(cfg.user.name).toBe("Ada");
    expect(cfg.defaultAgent).toBe("codex");
    expect(cfg.workspaces.map((x) => x.path)).toEqual([join(w.deps.home, "code", "app")]);
    expect(cfg.speech.provider).toBe("whisper");
    expect(w.downloads).toEqual([["large-v3-turbo-q5_0", "silero-v5.1.2"]]);
    expect(w.runner.writes()).toEqual([
      `bash ${join(w.deps.home, "app", "install.sh")} --agents`,
      "tailscale serve --bg 7777",
      "systemctl --user daemon-reload",
      "systemctl --user enable --now jarvis",
    ]);
    expect(w.written.get(systemdUnitPath(w.deps.home))).toContain(`ExecStart="${w.deps.jarvisPath}" start`);
    expect(w.paired).toBe(1);
    expect(prompt.asked[0]).toBe("What should Jarvis call you?");
    const text = w.io.text();
    expect(text).toContain("Setup finished, Ada.");
    expect(text).toContain("$ tailscale serve --bg 7777");
    noFunnel(w);
  });

  it("re-asks when the name is too long and uses the default on Enter", async () => {
    const prompt = new ScriptedPrompter(["x".repeat(65), ""]);
    const w = world({ prompt });
    await run(w, { step: "name" });
    expect(w.config.get().user.name).toBe("Ada Lovelace");
    expect(w.io.text()).toContain("64 characters or fewer");
  });

  it("stops cleanly on Ctrl-C with a note on how to resume", async () => {
    const w = world({ prompt: new ScriptedPrompter([new PromptInterrupted()]) });
    expect(await run(w)).toBe(130);
    expect(w.io.text()).toContain("Run `jarvis setup` to continue");
    expect(w.config.get().user.name).toBeNull();
  });
});

describe("jarvis setup --yes", () => {
  it("asks nothing, takes defaults, and leaves pairing to the user", async () => {
    const w = world();
    expect(await run(w, { yes: true })).toBe(0);
    const cfg = w.config.get();
    expect(cfg.user.name).toBe("Ada Lovelace"); // git user.name on Linux
    expect(cfg.defaultAgent).toBe("claude-code");
    expect(cfg.workspaces).toHaveLength(1);
    expect(w.runner.writes()).toContain("tailscale serve --bg 7777");
    expect(w.paired).toBe(0);
    expect(w.io.text()).toContain("Skipped:");
    expect(w.io.text()).toMatch(/pairing: run `jarvis pair` when your phone is ready/);
    noFunnel(w);
  });

  it("uses the macOS full name from id -F first", async () => {
    const w = world({ platform: "darwin", bins: { id: "/usr/bin/id" }, replies: { "id -F": { stdout: "Grace Hopper\n" } } });
    await run(w, { yes: true, step: "name" });
    expect(w.config.get().user.name).toBe("Grace Hopper");
  });

  it("falls back to $USER when there is no git name", async () => {
    const w = world({ bins: { git: null } });
    await run(w, { yes: true, step: "name" });
    expect(w.config.get().user.name).toBe("ada");
  });
});

describe("jarvis setup --dry-run", () => {
  it("runs no write commands and changes no files or config", async () => {
    const w = world();
    const before = readFileSync(w.config.paths.config, "utf8");
    expect(await run(w, { yes: true, dryRun: true })).toBe(0);
    expect(w.runner.calls.filter((c) => c.write)).toEqual([]);
    expect(w.written.size).toBe(0);
    expect(w.downloads).toEqual([]);
    expect(readFileSync(w.config.paths.config, "utf8")).toBe(before);
    const text = w.io.text();
    expect(text).toContain("would run: tailscale serve --bg 7777");
    expect(text).toContain("would run: systemctl --user enable --now jarvis");
    expect(text).toContain("Dry run finished. Nothing was changed.");
    expect(text).not.toMatch(/Skill pack installed|Served at|Background service installed/);
  });
});

describe("jarvis setup: finished steps are skipped", () => {
  function finished(w: World): void {
    w.config.update((c) => {
      c.user.name = "Ada";
    });
    w.config.addWorkspace(join(w.deps.home, "code", "app"));
    w.written.set(join(w.deps.home, ".claude", "skills", "superskill", ".superskill-pack"), "");
    for (const m of w.models) m.verified = true;
    w.written.set(systemdUnitPath(w.deps.home), renderSystemdUnit({ jarvisPath: w.deps.jarvisPath!, nodePath: w.deps.nodePath, home: w.deps.home }));
    w.daemon.running = true;
  }

  it("runs nothing when everything is already set", async () => {
    const w = world({ replies: { "tailscale serve status --json": { stdout: SERVED } } });
    finished(w);
    expect(await run(w, { yes: true })).toBe(0);
    expect(w.runner.writes()).toEqual([]);
    const text = w.io.text();
    expect(text).toContain("Jarvis calls you Ada.");
    expect(text).toContain("Jarvis is served inside your tailnet at https://box.tail123.ts.net");
    expect(text).toContain("Jarvis starts at login");
    expect(text).toContain("Already set:");
  });

  it("--step re-runs a finished step", async () => {
    const w = world({ prompt: new ScriptedPrompter(["Ada L."]) });
    finished(w);
    await run(w, { step: "name" });
    expect(w.config.get().user.name).toBe("Ada L.");
  });
});

describe("jarvis setup: phone access", () => {
  it("explains how to install Tailscale when it is missing and runs nothing", async () => {
    const w = world({ bins: { tailscale: null } });
    await run(w, { yes: true, step: "phone" });
    expect(w.runner.calls.filter((c) => c.cmd.includes("tailscale"))).toEqual([]);
    expect(w.io.text()).toContain("Tailscale is not installed");
    expect(w.io.text()).toMatch(/Needs you: +│\n│ {3}! install Tailscale: curl -fsSL https:\/\/tailscale.com\/install.sh \| sh/);
  });

  it("asks for sign-in when Tailscale is not running", async () => {
    const w = world({ replies: { "tailscale status --json": { stdout: JSON.stringify({ BackendState: "NeedsLogin" }) } } });
    await run(w, { yes: true, step: "phone" });
    expect(w.runner.writes()).toEqual([]);
    expect(w.io.text()).toContain("not signed in");
  });

  it("never runs funnel, and warns when Funnel is already on", async () => {
    const w = world({ replies: { "tailscale serve status --json": { stdout: JSON.stringify({ AllowFunnel: { "box:443": true } }) } } });
    await run(w, { yes: true, step: "phone" });
    noFunnel(w);
    expect(w.runner.writes()).toEqual(["tailscale serve --bg 7777"]);
    expect(w.io.text()).toContain("Tailscale Funnel is on");
  });

  it("the runner refuses funnel and sudo outright", async () => {
    for (const args of [["funnel", "7777"], ["funnel", "--bg", "7777"], ["serve", "--funnel", "7777"]]) {
      expect(() => assertAllowed({ cmd: "/usr/bin/tailscale", args })).toThrow(ForbiddenCommandError);
      await expect(processRunner.run({ cmd: "tailscale", args, write: true })).rejects.toThrow(/funnel/);
    }
    expect(() => assertAllowed({ cmd: "sudo", args: ["tailscale", "up"] })).toThrow(ForbiddenCommandError);
    expect(() => assertAllowed({ cmd: "tailscale", args: ["serve", "--bg", "7777"] })).not.toThrow();
  });
});

describe("jarvis setup: voice", () => {
  it("offers Parakeet only when this build has it", async () => {
    const seen: string[][] = [];
    const prompt: Prompter = {
      text: async () => "",
      confirm: async () => false,
      select: async (_q, choices, def) => {
        seen.push(choices.map((c) => c.value));
        return def;
      },
      close: () => undefined,
    };
    await run(world({ prompt, parakeet: true }), { step: "voice" });
    await run(world({ prompt, parakeet: false }), { step: "voice" });
    expect(seen).toEqual([
      ["whisper", "parakeet", "skip"],
      ["browser", "off"],
      ["whisper", "skip"],
      ["browser", "off"],
    ]);
  });

  it("Parakeet downloads its model and reports the missing transcribe-cli", async () => {
    const w = world({ prompt: new ScriptedPrompter(["parakeet", true, false, ""]), bins: { git: "/usr/bin/git" } });
    await run(w, { step: "voice" });
    expect(w.config.get().speech.provider).toBe("parakeet");
    expect(w.downloads[0]).toContain("parakeet-unified-en-q8_0");
    expect(w.io.text()).toContain("transcribe-cli");
    expect(w.runner.writes()).toEqual([]);
  });

  it("Parakeet: builds transcribe.cpp after a yes and points the config at it", async () => {
    const w = world({ prompt: new ScriptedPrompter(["parakeet", true, true, ""]), bins: { git: "/usr/bin/git", cmake: "/opt/homebrew/bin/cmake" } });
    await run(w, { step: "voice" });
    const writes = w.runner.writes();
    expect(writes[0]).toMatch(/^git clone --depth 1 https:\/\/github.com\/anomalyco\/transcribe.cpp .*\.jarvis\/tools\/transcribe.cpp$/);
    expect(writes.slice(1).every((c) => c.startsWith("cmake "))).toBe(true);
    expect(w.config.get().speech.parakeet.binaryPath).toMatch(/transcribe.cpp\/build\/bin\/transcribe-cli$/);
  });
});

describe("jarvis setup: speech out", () => {
  const sttReady = (w: World): void => {
    for (const m of w.models) m.verified = true;
  };

  it("offers Kokoro only on Apple Silicon, where it is the default", async () => {
    const seen: string[][] = [];
    const prompt: Prompter = {
      text: async () => "",
      confirm: async () => false,
      select: async (q, choices, def) => {
        if (q.startsWith("Should Jarvis speak back")) seen.push([...choices.map((c) => c.value), `default=${def}`]);
        return def;
      },
      close: () => undefined,
    };
    await run(world({ prompt, platform: "darwin", arch: "arm64" }), { step: "voice" });
    await run(world({ prompt, platform: "darwin", arch: "x64" }), { step: "voice" });
    await run(world({ prompt, platform: "linux", arch: "arm64" }), { step: "voice" });
    expect(seen).toEqual([
      ["browser", "kokoro-mlx", "off", "default=kokoro-mlx"],
      ["browser", "off", "default=browser"],
      ["browser", "off", "default=browser"],
    ]);
  });

  it("Kokoro not ready: shows the install command and runs it only after a yes", async () => {
    const w = world({ platform: "darwin", arch: "arm64", bins: { uv: "/opt/homebrew/bin/uv" }, prompt: new ScriptedPrompter(["", "kokoro-mlx", true, false]) });
    sttReady(w);
    const orig = w.deps.runner.run.bind(w.deps.runner);
    w.deps.runner.run = async (spec) => {
      if (spec.cmd.endsWith("/uv")) w.kokoro.ready = true;
      return orig(spec);
    };
    await run(w, { step: "voice" });
    expect(w.runner.writes()).toEqual(["uv tool install --prerelease=allow mlx-audio[server] --with misaki[en] --with spacy<4"]);
    expect(w.kokoro.enabled).toEqual([{ voice: "bm_george" }]);
    expect(w.io.text()).toContain("Kokoro is ready (voice bm_george).");
    expect(w.io.text()).toContain("Turkish replies use the browser voice.");
  });

  it("Kokoro install declined: nothing runs and the hint is printed", async () => {
    const w = world({ platform: "darwin", arch: "arm64", bins: { uv: "/opt/homebrew/bin/uv" }, prompt: new ScriptedPrompter(["", "kokoro-mlx", false]) });
    sttReady(w);
    await run(w, { step: "voice" });
    expect(w.runner.writes()).toEqual([]);
    expect(w.io.text()).toContain("uv tool install");
    expect(w.io.text()).toMatch(/Needs you: +│\n│ {3}! Kokoro/);
  });

  it("--yes picks Kokoro but installs nothing without --install-deps", async () => {
    const w = world({ platform: "darwin", arch: "arm64", bins: { uv: "/opt/homebrew/bin/uv" } });
    await run(w, { yes: true, step: "voice" });
    expect(w.kokoro.enabled).toEqual([{ voice: "bm_george" }]);
    expect(w.runner.writes()).toEqual([]);
  });

  it("downloads Kokoro's weights when only the model is missing", async () => {
    const w = world({ platform: "darwin", arch: "arm64", bins: { "mlx_audio.tts.generate": "/Users/x/.local/bin/mlx_audio.tts.generate" }, prompt: new ScriptedPrompter(["", "kokoro-mlx", true, false]) });
    sttReady(w);
    w.kokoro.hint = 'Download the model once: `mlx_audio.tts.generate --model mlx-community/Kokoro-82M-bf16 --text "Hello" --voice bm_george --lang_code b` (about 330 MB).';
    const orig = w.deps.runner.run.bind(w.deps.runner);
    w.deps.runner.run = async (spec) => {
      if (spec.cmd.endsWith("mlx_audio.tts.generate")) w.kokoro.ready = true;
      return orig(spec);
    };
    await run(w, { step: "voice" });
    expect(w.runner.writes()).toEqual(["mlx_audio.tts.generate --model mlx-community/Kokoro-82M-bf16 --text Hello --voice bm_george --lang_code b"]);
    expect(w.io.text()).toContain("Kokoro is ready (voice bm_george).");
  });

  it("--yes --install-deps installs Kokoro", async () => {
    const w = world({ platform: "darwin", arch: "arm64", bins: { uv: "/opt/homebrew/bin/uv" } });
    await run(w, { yes: true, installDeps: true, step: "voice" });
    expect(w.runner.writes().some((c) => c.startsWith("uv tool install"))).toBe(true);
  });

  it("the real Kokoro hint installs spaCy's English model too (or Kokoro never speaks)", () => {
    expect(SetupWizard.commandFromHint(KOKORO_INSTALL_HINT)).toEqual([
      "uv", "tool", "install", "--prerelease=allow", "mlx-audio[server]==0.6.9", "--with", "misaki[en]", "--with", "spacy>=3.8,<4", "--with", SPACY_EN_MODEL,
    ]);
  });

  it("only offers package-manager commands from a hint", () => {
    expect(SetupWizard.commandFromHint('run `pip install "mlx-audio[server]" misaki` now')).toEqual(["pip", "install", "mlx-audio[server]", "misaki"]);
    expect(SetupWizard.commandFromHint("no command here")).toBeNull();
  });
});

describe("jarvis setup: claude sign-in", () => {
  it("explains login and never asks for a key", async () => {
    const prompt = new ScriptedPrompter([""]);
    const w = world({ prompt, signedIn: null });
    await run(w, { step: "agent" });
    const text = w.io.text();
    expect(text).toContain("/login");
    expect(text).toContain("never asks for or stores your key");
    expect(prompt.asked.join(" ")).not.toMatch(/key|token/i);
  });
});

describe("service files", () => {
  const input = { jarvisPath: "/Users/ada lovelace/.local/bin/jarvis", nodePath: "/opt/homebrew/bin/node", home: "/Users/ada lovelace" };

  it("renders the LaunchAgent with the real paths and no placeholders", () => {
    const plist = renderLaunchAgent({ ...input, jarvisPath: "/Users/a&b/.local/bin/jarvis", home: "/Users/a&b" });
    expect(plist).toContain("<string>/Users/a&amp;b/.local/bin/jarvis</string>");
    expect(plist).toContain("<string>/Users/a&amp;b/Library/Logs/jarvis.log</string>");
    expect(plist).not.toMatch(/USERNAME|\/usr\/local\/bin\/jarvis/);
    expect(plist).toContain("<string>start</string>");
    expect(plist).not.toMatch(/--lan|funnel/);
  });

  it("renders the systemd unit with a quoted ExecStart and escaped %", () => {
    const unit = renderSystemdUnit({ ...input, jarvisPath: "/home/ada/100%/bin/jarvis", home: "/home/ada" });
    expect(unit).toContain('ExecStart="/home/ada/100%%/bin/jarvis" start');
    expect(unit).toMatch(/^Environment="PATH=\/home\/ada\/100%%\/bin:\/opt\/homebrew\/bin:\/home\/ada\/.local\/bin:/m);
    expect(unit).not.toMatch(/--lan|funnel|\/usr\/bin\/env jarvis/);
  });

  it("macOS: writes the LaunchAgent and bootstraps it in the user's GUI domain", async () => {
    const w = world({ platform: "darwin" });
    await run(w, { yes: true, step: "service" });
    const path = launchAgentPath(w.deps.home);
    expect(w.written.get(path)).toContain(`<string>${w.deps.jarvisPath}</string>`);
    expect(w.runner.writes()).toEqual([`launchctl bootstrap gui/501 ${path}`]);
  });

  it("Linux without a systemd user session explains instead of failing", async () => {
    const w = world({ replies: { "systemctl --user show-environment": { code: 1 } } });
    await run(w, { yes: true, step: "service" });
    expect(w.written.size).toBe(0);
    expect(w.io.text()).toContain("No systemd user session");
  });
});

describe("setup arguments and helpers", () => {
  it("parses flags and rejects unknown steps", () => {
    expect(parseSetupArgs(["--yes", "--dry-run", "--step", "voice"])).toEqual({ yes: true, dryRun: true, installDeps: false, step: "voice" });
    expect(parseSetupArgs(["--yes", "--install-deps"]).installDeps).toBe(true);
    expect(() => parseSetupArgs(["--step", "nope"])).toThrow(UsageError);
    expect(() => parseSetupArgs(["--bogus"])).toThrow(UsageError);
  });

  it("shows commands shell-quoted", () => {
    expect(formatCommand("tailscale", ["serve", "--bg", "7777"])).toBe("tailscale serve --bg 7777");
    expect(formatCommand("bash", ["/a b/install.sh"])).toBe("bash '/a b/install.sh'");
  });

  it("parses yes/no answers", () => {
    expect(parseAnswer.confirm("", true)).toBe(true);
    expect(parseAnswer.confirm("N", true)).toBe(false);
    expect(parseAnswer.confirm("maybe", true)).toBeNull();
  });

  it("rejects an empty or over-long user.name in config", () => {
    const { dir, cleanup } = tmpDir();
    try {
      const c = new ConfigStore(dir);
      c.init();
      expect(() => c.update((x) => void (x.user.name = "   "))).toThrow();
      expect(() => c.update((x) => void (x.user.name = "x".repeat(65)))).toThrow();
      expect(c.update((x) => void (x.user.name = "  Ada  ")).user.name).toBe("Ada");
    } finally {
      cleanup();
    }
  });
});

describe("jarvis setup: installs missing tools only after asking", () => {
  const noWhisper = (w: World): void => {
    w.deps.speech.whisperBinary = () => null;
    for (const m of w.models) m.verified = true;
  };

  it("offers `brew install whisper-cpp` and runs it after a yes", async () => {
    const w = world({ platform: "darwin", bins: { brew: "/opt/homebrew/bin/brew" }, prompt: new ScriptedPrompter(["1", true, ""]) });
    noWhisper(w);
    await run(w, { step: "voice" });
    expect(w.runner.writes()).toEqual(["brew install whisper-cpp"]);
    expect(w.io.text()).toContain("$ brew install whisper-cpp");
    expect(w.io.text()).toContain("Installed whisper.cpp");
  });

  it("a no runs nothing and lists the command under Needs you", async () => {
    const w = world({ platform: "darwin", bins: { brew: "/opt/homebrew/bin/brew" }, prompt: new ScriptedPrompter(["1", false, ""]) });
    noWhisper(w);
    await run(w, { step: "voice" });
    expect(w.runner.writes()).toEqual([]);
    expect(w.io.text()).toMatch(/! install whisper\.cpp: brew install whisper-cpp/);
  });

  it("--yes installs nothing unless --install-deps is given", async () => {
    const a = world({ platform: "darwin", bins: { brew: "/opt/homebrew/bin/brew", tailscale: null } });
    noWhisper(a);
    await run(a, { yes: true });
    expect(a.runner.writes().filter((c) => c.startsWith("brew"))).toEqual([]);
    expect(a.io.text()).toContain("add --install-deps to allow");

    const b = world({ platform: "darwin", bins: { brew: "/opt/homebrew/bin/brew", tailscale: null } });
    noWhisper(b);
    await run(b, { yes: true, installDeps: true });
    expect(b.runner.writes().filter((c) => c.startsWith("brew"))).toEqual(["brew install whisper-cpp", "brew install --cask tailscale"]);
  });

  it("--dry-run shows the install and runs nothing", async () => {
    const w = world({ platform: "darwin", bins: { brew: "/opt/homebrew/bin/brew", tailscale: null }, prompt: new ScriptedPrompter([true]) });
    await run(w, { step: "phone", dryRun: true });
    expect(w.runner.calls.filter((c) => c.write)).toEqual([]);
    expect(w.io.text()).toContain("would run: brew install --cask tailscale");
    expect(w.io.text()).toMatch(/Needs you/);
  });

  it("never offers an install that needs sudo", () => {
    expect(brewInstallArgs("tailscale", "linux", true)).toBeNull();
    expect(brewInstallArgs("whisper", "linux", false)).toBeNull();
    expect(brewInstallArgs("whisper", "win32", true)).toBeNull();
    expect(brewInstallArgs("tailscale", "darwin", true)).toEqual(["install", "--cask", "tailscale"]);
    expect(brewInstallArgs("git", "darwin", true)).toEqual(["install", "git"]);
  });
});

describe("jarvis setup: pairing", () => {
  function withDesktopApp(w: World): void {
    w.written.set("/Applications/Jarvis.app/Contents/Info.plist", `<key>CFBundleIdentifier</key><string>${DESKTOP_BUNDLE_ID}</string>`);
    w.deps.pairCode = async () => ({ code: "ABCD2345" });
    w.daemon.running = true;
  }

  it("pairs the desktop app through its jarvis:// link, then shows the phone QR", async () => {
    const w = world({ platform: "darwin", bins: { open: "/usr/bin/open" }, prompt: new ScriptedPrompter([true, true]) });
    withDesktopApp(w);
    await run(w, { step: "pair" });
    expect(w.runner.writes()).toEqual(["open jarvis://pair/ABCD2345"]);
    expect(w.paired).toBe(1);
    const text = w.io.text();
    expect(text).toContain("The Jarvis desktop app is installed (/Applications/Jarvis.app)");
    expect(text).toContain("desktop app: pairing link opened");
  });

  it("ignores another app called Jarvis.app", async () => {
    const w = world({ platform: "darwin", prompt: new ScriptedPrompter([false]) });
    withDesktopApp(w);
    w.written.set("/Applications/Jarvis.app/Contents/Info.plist", "<string>com.example.other</string>");
    await run(w, { step: "pair" });
    expect(w.runner.writes()).toEqual([]);
    expect(w.io.text()).not.toContain("desktop app is installed");
  });

  it("--dry-run requests no code and opens nothing", async () => {
    let asked = 0;
    const w = world({ platform: "darwin", prompt: new ScriptedPrompter([true, true]) });
    withDesktopApp(w);
    w.deps.pairCode = async () => {
      asked++;
      return { code: "X" };
    };
    await run(w, { step: "pair", dryRun: true });
    expect(asked).toBe(0);
    expect(w.paired).toBe(0);
    expect(w.runner.calls.filter((c) => c.write)).toEqual([]);
    expect(w.io.text()).toContain("would run: open jarvis://pair/<code>");
  });
});

describe("jarvis setup: summary", () => {
  it("is framed, honest about skipped steps, and lists at most three next commands", async () => {
    const w = world({ replies: { "tailscale serve status --json": { stdout: SERVED } } });
    await run(w, { yes: true });
    const lines = w.io.lines;
    const top = lines.findIndex((l) => l.startsWith("╭"));
    const bottom = lines.findIndex((l) => l.startsWith("╰"));
    expect(top).toBeGreaterThan(0);
    const panel = lines.slice(top, bottom + 1);
    expect(new Set(panel.map(visibleWidth)).size).toBe(1); // every row the same width
    const text = panel.join("\n");
    expect(text).toContain("On your phone: https://box.tail123.ts.net");
    expect(text).toMatch(/Skipped:[\s\S]*pairing/);
    expect(text).not.toMatch(/Configured:[^]*pairing code shown/);
    const next = panel.slice(panel.findIndex((l) => l.includes("Next:")) + 1, -1).filter((l) => l.includes("jarvis "));
    expect(next.length).toBeLessThanOrEqual(3);
  });

  it("nextCommands puts the useful command first", () => {
    const r = new SetupReport();
    expect(nextCommands(r, { dryRun: true, daemonRunning: false, paired: false })[0]).toEqual(["jarvis setup", "do it for real"]);
    r.add("needs", "x");
    expect(nextCommands(r, { dryRun: false, daemonRunning: true, paired: true }).map((x) => x[0])).toEqual(["jarvis doctor", "jarvis pair", "jarvis setup --step <name>"]);
    expect(nextCommands(new SetupReport(), { dryRun: false, daemonRunning: false, paired: false }).map((x) => x[0])).toEqual(["jarvis start", "jarvis pair", "jarvis setup --step <name>"]);
  });

  it("shows step headers with progress", async () => {
    const w = world();
    await run(w, { yes: true, step: "workspaces" });
    expect(w.io.text()).toContain("Step 4 of 9 · Workspaces");
  });
});

describe("terminal ui helpers", () => {
  const plain = { color: false, unicode: true };
  const ascii = { color: false, unicode: false };
  const color = { color: true, unicode: true };

  it("wraps on word boundaries with a hanging indent and breaks long words", () => {
    expect(wrap("short", 10)).toEqual(["short"]);
    expect(wrap("one two three four", 9, "  ")).toEqual(["one two", "  three", "  four"]);
    expect(wrap("  ab cd", 6, "    ")).toEqual(["  ab", "    cd"]);
    expect(wrap("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
    for (const l of wrap("x ".repeat(50) + "y".repeat(30), 20, "  ")) expect(l.length).toBeLessThanOrEqual(20);
  });

  it("draws a box whose rows all have the same width, colors included", () => {
    const rows = box(color, ["\u001b[1mbold\u001b[22m", "a longer line here", ""]);
    expect(new Set(rows.map(visibleWidth)).size).toBe(1);
    expect(stripAnsi(rows[0]!)).toMatch(/^╭─+╮$/);
    expect(box(ascii, ["hi"])).toEqual(["+----+", "| hi |", "+----+"]);
    const wrapped = box(plain, ["  ! " + "word ".repeat(30)], 40);
    expect(wrapped.every((r) => visibleWidth(r) <= 40)).toBe(true);
    expect(wrapped.length).toBeGreaterThan(3);
  });

  it("formats elapsed time", () => {
    expect(formatElapsed(420)).toBe("0.4s");
    expect(formatElapsed(9_990)).toBe("9.9s");
    expect(formatElapsed(12_300)).toBe("12s");
    expect(formatElapsed(65_000)).toBe("1m 05s");
    expect(formatElapsed(3_720_000)).toBe("1h 02m");
  });

  it("respects color off and ASCII terminals", () => {
    expect(stepHeader(plain, 3, 9, "Workspaces")).toBe("Step 3 of 9 · Workspaces");
    expect(stepHeader(ascii, 3, 9, "Workspaces")).toBe("Step 3 of 9 - Workspaces");
    expect(stepHeader(color, 1, 2, "X")).toContain("\u001b[");
    expect(columns([["a", "x"], ["abc", "y"], ["z", ""]])).toEqual(["a     x", "abc   y", "z"]);
  });

  it("lists select choices aligned with the default marked", () => {
    const lines = formatChoices(
      [
        { value: "w", label: "Whisper", hint: "multilingual" },
        { value: "s", label: "Not now" },
      ],
      "w",
      ascii,
    );
    expect(lines).toEqual(["    > 1  Whisper   multilingual, default", "      2  Not now"]);
  });

  it("spinner animates only on a terminal and prints one final line", async () => {
    const outLines: string[] = [];
    const frames: string[] = [];
    let t = 0;
    const sp = startSpinner({ label: "Working", style: plain, live: { write: (c) => frames.push(c) }, out: (l) => outLines.push(l), now: () => t, intervalMs: 1 });
    t = 1500;
    await new Promise((r) => setTimeout(r, 5));
    sp.stop("done");
    expect(frames.some((f) => f.includes("Working") && f.includes("1.5s"))).toBe(true);
    expect(outLines).toEqual(["done"]);

    const plainLines: string[] = [];
    const p = startSpinner({ label: "Working", style: plain, live: null, out: (l) => plainLines.push(l), start: "· Working..." });
    p.update("ignored");
    p.stop("✓ Worked");
    expect(plainLines).toEqual(["· Working...", "✓ Worked"]);
  });
});
