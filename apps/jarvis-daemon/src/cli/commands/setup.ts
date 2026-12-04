import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { AdminClient } from "../../admin/client.js";
import { adminRoutes, PairCodeResponseSchema } from "../../admin/contract.js";
import { claudeAuthHint } from "../../agents/claude-detect.js";
import type { ConfigStore } from "../../config/config.js";
import { ConfigSchema } from "../../config/schema.js";
import { findTranscribeCli, findWhisperServer } from "../../speech/binary.js";
import { SPEECH_CATALOG } from "../../speech/catalog.js";
import { ModelStore } from "../../speech/model-store.js";
import { checkKokoroTts, enableKokoroTts } from "../../speech/tts/setup.js";
import { processRunner } from "../../setup/runner.js";
import { SetupWizard, STEP_NAMES, type SetupDeps, type StepName, type Style } from "../../setup/wizard.js";
import { findOnPath } from "../../util/which.js";
import { VERSION } from "../../version.js";
import { agentRegistry, prerequisiteChecks } from "../checks.js";
import { UsageError, type CliIO, type CommandHandler } from "../io.js";
import { DefaultsPrompter, ReadlinePrompter } from "../prompt.js";
import { pairCommand } from "./pair.js";
import { speechCommand } from "./speech.js";

const USAGE = `usage: jarvis setup [--yes] [--dry-run] [--install-deps] [--step <${STEP_NAMES.join("|")}>]

  --yes           take every default, ask nothing (CI, scripted installs)
  --dry-run       show what would change and which commands would run; change nothing
  --install-deps  with --yes: also run the offered Homebrew installs (whisper.cpp,
                  Tailscale, git). Never sudo, never another package manager.
  --step NAME     run one step again, even if it is already done`;

/** Unicode markers unless the terminal is unlikely to render them. */
export function detectStyle(env: NodeJS.ProcessEnv, platform: NodeJS.Platform, isTTY: boolean): Style {
  const color = isTTY && env.NO_COLOR === undefined && env.TERM !== "dumb";
  const locale = env.LC_ALL || env.LC_CTYPE || env.LANG || "";
  const unicode = platform === "win32" ? !!(env.WT_SESSION || env.TERM_PROGRAM) : /utf-?8/i.test(locale) || platform === "darwin";
  return { color, unicode };
}

/** The checkout this command runs from (holds install.sh and skills/), or null. */
export function findRepoRoot(start: string = dirname(fileURLToPath(import.meta.url))): string | null {
  let dir = start;
  for (;;) {
    if (existsSync(join(dir, "install.sh")) && existsSync(join(dir, "skills", "superskill", "SKILL.md"))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function realSetupDeps(io: CliIO, config: ConfigStore, interactive: boolean): SetupDeps {
  // install.sh passes the shim it wrote, which may not be on PATH yet.
  const launcher = process.env.JARVIS_LAUNCHER;
  const jarvisPath = launcher && isAbsolute(launcher) && existsSync(launcher) ? launcher : findOnPath("jarvis");
  const script = process.argv[1];
  const style = detectStyle(process.env, process.platform, process.stdout.isTTY === true);
  return {
    io,
    config,
    prompt: interactive ? new ReadlinePrompter(undefined, style) : new DefaultsPrompter(),
    runner: processRunner,
    platform: process.platform,
    env: process.env,
    home: homedir(),
    cwd: process.cwd(),
    uid: typeof process.getuid === "function" ? process.getuid() : null,
    nodePath: process.execPath,
    jarvisPath,
    // Node will not spawn a .cmd launcher without a shell, so Windows always uses node + this script.
    jarvisCommand: jarvisPath && process.platform !== "win32" ? { cmd: jarvisPath, args: [] } : { cmd: process.execPath, args: script ? [script] : [] },
    repoRoot: findRepoRoot(),
    style,
    live: process.stdout.isTTY === true && process.env.TERM !== "dumb" && !process.env.CI ? process.stdout : null,
    version: VERSION,
    pairCode: () => new AdminClient(config.paths).request("POST", adminRoutes.pairCode, PairCodeResponseSchema),
    prerequisites: () => prerequisiteChecks(config),
    detectAgents: () => agentRegistry(config).detectAll(),
    claudeAuth: () => claudeAuthHint(),
    daemonRunning: () => new AdminClient(config.paths).isRunning(),
    pair: () => pairCommand([], { io, config }),
    arch: process.arch,
    tts: {
      checkKokoro: () => checkKokoroTts(config),
      enableKokoro: (choice) => enableKokoroTts(config, choice),
    },
    speech: {
      parakeetAvailable: () => SPEECH_CATALOG.some((e) => e.kind === "parakeet") && ConfigSchema.safeParse({ speech: { provider: "parakeet" } }).success,
      models: () => {
        const store = new ModelStore(config.paths.modelsDir);
        return SPEECH_CATALOG.map((e) => ({ id: e.id, kind: e.kind, bytes: e.bytes, verified: store.isVerified(e.id) }));
      },
      whisperBinary: () => findWhisperServer({ configured: config.get().speech.binaryPath }),
      parakeetBinary: () => findTranscribeCli({ configured: config.get().speech.parakeet.binaryPath }),
      download: (ids, progress) =>
        speechCommand(["download", ...ids], { io: progress ? { ...io, out: (l = "") => progress(l), err: (l) => progress(l, true) } : io, config }),
    },
    files: {
      exists: (p) => existsSync(p),
      read: (p) => {
        try {
          return readFileSync(p, "utf8");
        } catch {
          return null;
        }
      },
      write: (p, data) => {
        mkdirSync(dirname(p), { recursive: true });
        writeFileSync(p, data, { mode: 0o644 });
      },
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}

export interface SetupArgs {
  yes: boolean;
  dryRun: boolean;
  installDeps: boolean;
  step?: StepName;
}

export function parseSetupArgs(args: string[]): SetupArgs {
  let parsed;
  try {
    parsed = parseArgs({ args, options: { yes: { type: "boolean", short: "y", default: false }, "dry-run": { type: "boolean", default: false }, "install-deps": { type: "boolean", default: false }, step: { type: "string" }, help: { type: "boolean", short: "h", default: false } }, strict: true });
  } catch (err) {
    throw new UsageError(`${err instanceof Error ? err.message : String(err)}\n${USAGE}`);
  }
  const v = parsed.values;
  if (v.help) throw new UsageError(USAGE);
  if (v.step !== undefined && !(STEP_NAMES as readonly string[]).includes(v.step)) throw new UsageError(`Unknown step "${v.step}".\n${USAGE}`);
  return { yes: v.yes === true, dryRun: v["dry-run"] === true, installDeps: v["install-deps"] === true, step: v.step as StepName | undefined };
}

/** `jarvis setup`: interactive onboarding. With no terminal it takes the defaults. */
export const setupCommand: CommandHandler = async (args, { io, config }) => {
  const opts = parseSetupArgs(args);
  const interactive = process.stdin.isTTY === true && process.stdout.isTTY === true;
  if (!interactive && !opts.yes) io.out("No terminal to ask questions on; using the defaults (same as --yes).");
  const deps = realSetupDeps(io, config, interactive && !opts.yes);
  const onSigint = (): void => {
    io.out("\nSetup stopped. Steps already finished are kept. Run `jarvis setup` to continue.");
    process.exit(130);
  };
  process.on("SIGINT", onSigint);
  try {
    return await new SetupWizard(deps, { ...opts, yes: opts.yes || !interactive }).run();
  } finally {
    process.off("SIGINT", onSigint);
    deps.prompt.close();
  }
};
