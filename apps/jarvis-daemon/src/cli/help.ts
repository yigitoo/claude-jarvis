/**
 * `jarvis`, `jarvis help [command]` and `jarvis <command> -h`: grouped, aligned help with the
 * dot-matrix mark, a live service line, per-command detail and shell completion. Rendering is
 * pure (style and status are passed in); only `probeService` touches the network.
 */
import { VERSION } from "../version.js";
import { glyphs, paint, visibleWidth, type Style } from "./ui.js";

export interface CommandHelp {
  name: string;
  /** Argument synopsis shown after the name, e.g. "[--port N] [--lan]". */
  args: string;
  summary: string;
  /** Subcommands (name + synopsis + summary), for help and completion. */
  subs?: ReadonlyArray<readonly [string, string, string]>;
  options?: ReadonlyArray<readonly [string, string]>;
  notes?: readonly string[];
  examples?: readonly string[];
}

interface Group {
  title: string;
  commands: readonly CommandHelp[];
}

const STEPS = "name, prereqs, agent, workspaces, skills, voice, phone, service, pair";

export const GROUPS: readonly Group[] = [
  {
    title: "Get started",
    commands: [
      {
        name: "setup",
        args: "[--yes] [--dry-run] [--step S]",
        summary: "guided setup, one step at a time",
        options: [
          ["-y, --yes", "take every default, ask nothing"],
          ["--dry-run", "show what would change and which commands would run; change nothing"],
          ["--install-deps", "with --yes: also run the offered Homebrew installs"],
          ["--step <name>", `run one step again (${STEPS})`],
        ],
        notes: ["Finished steps are skipped, so it is safe to run again."],
        examples: ["jarvis setup", "jarvis setup --step voice", "jarvis setup --dry-run --yes"],
      },
      {
        name: "start",
        args: "[--port N] [--lan]",
        summary: "run the service here (127.0.0.1:7777)",
        options: [
          ["--port N", "listen on another port (default 7777)"],
          ["--lan", "bind to every interface over plain HTTP (prefer tailscale serve)"],
        ],
        notes: ["Setup can install it as a login service instead, so you rarely need this."],
        examples: ["jarvis start", "jarvis start --port 7780"],
      },
      { name: "status", args: "", summary: "service, devices, tasks, approvals", examples: ["jarvis status"] },
      { name: "doctor", args: "", summary: "check everything Jarvis needs", examples: ["jarvis doctor"] },
    ],
  },
  {
    title: "Phone and devices",
    commands: [
      {
        name: "pair",
        args: "",
        summary: "one-time code + QR for a phone or browser",
        notes: [
          "The code works once and expires after 5 minutes.",
          "Phone: scan the QR code. Browser: type the code on the pair screen.",
          "The desktop app on this computer pairs itself with one click; it needs no code.",
        ],
        examples: ["jarvis pair"],
      },
      {
        name: "devices",
        args: "[revoke <id>]",
        summary: "paired devices; sign one out",
        subs: [
          ["list", "", "paired devices (default)"],
          ["revoke", "<id>", "sign a device out for good"],
        ],
        examples: ["jarvis devices", "jarvis devices revoke dev_3f2a"],
      },
    ],
  },
  {
    title: "Projects and automation",
    commands: [
      {
        name: "workspace",
        args: "add|list|remove",
        summary: "folders the agent may work in",
        subs: [
          ["add", "<path> [--name <name>]", "allow a folder"],
          ["list", "", "allowed folders"],
          ["remove", "<id|path>", "stop allowing a folder"],
        ],
        examples: ["jarvis workspace add ~/code/api --name api", "jarvis workspace list"],
      },
      {
        name: "action",
        args: "add|list|remove",
        summary: "open apps and URLs, media keys, saved tasks",
        subs: [
          ["add", "<kind> <target> --name <name>", "kinds: open-app, open-url, open-path, media, task"],
          ["list", "", "saved actions"],
          ["remove", "<id>", "delete an action"],
        ],
        options: [
          ["--phrase <p>", "spoken phrase that runs it (repeatable)"],
          ["--confirm", "ask before running"],
        ],
        examples: [
          'jarvis action add open-app "Spotify" --name music --phrase "play music"',
          "jarvis action add media play-pause --name pause",
        ],
      },
      {
        name: "brain",
        args: "search|get|add|backlinks",
        summary: "local notes the agents read and write",
        subs: [
          ["search", "<query>", "full-text search"],
          ["get", "<slug>", "print a page"],
          ["add", "<slug> [--title T] [--type T] [--file F]", "create or replace a page (stdin without --file)"],
          ["backlinks", "<slug>", "pages that link here"],
        ],
        examples: ['jarvis brain search "deploy"', "jarvis brain add release-notes --file notes.md"],
      },
    ],
  },
  {
    title: "Voice",
    commands: [
      {
        name: "speech",
        args: "status|download|test|say",
        summary: "on-device speech to text, spoken replies",
        subs: [
          ["status", "", "engines, models and what is missing"],
          ["download", "[model...]", "fetch speech models (checked against pinned sha256)"],
          ["test", "<file.wav> [--language tr|en|auto]", "transcribe a file"],
          ["say", '"text" [--voice V] [--speed S] [--out F]', "speak through the configured voice"],
        ],
        examples: ["jarvis speech status", 'jarvis speech say "Good evening."'],
      },
    ],
  },
  {
    title: "Agents and settings",
    commands: [
      { name: "mcp", args: "", summary: "MCP server (brain, artifacts) for agents", examples: ["claude mcp add jarvis -- jarvis mcp"] },
      {
        name: "config",
        args: "get|set",
        summary: "read or change settings",
        subs: [
          ["get", "[key]", "print one setting or all"],
          ["set", "<key> <value>", "change a setting"],
        ],
        examples: ["jarvis config get", "jarvis config set name Studio"],
      },
      { name: "completion", args: "zsh|bash", summary: "Tab completion for your shell", examples: ['eval "$(jarvis completion zsh)"   # add to ~/.zshrc'] },
    ],
  },
];

export const ALL_COMMANDS: readonly CommandHelp[] = GROUPS.flatMap((g) => g.commands);
export const findCommand = (name: string): CommandHelp | undefined => ALL_COMMANDS.find((c) => c.name === name);

/** What the help header says about the running service. */
export type ServiceState = { running: true; url: string; devices?: number } | { running: false } | null;

/** Dot-matrix "j" (same glyph as the app icon): # ink, o signal dot, . off. */
const MARK = ["....o..", ".......", "...##..", "....#..", "....#..", ".#..#..", "..##..."] as const;

function markLines(style: Style): string[] {
  const on = style.unicode ? "●" : "#";
  const off = style.unicode ? "·" : ".";
  return MARK.map((row) =>
    [...row]
      .map((c) => (c === "#" ? paint(style, "bold", on) : c === "o" ? paint(style, "ember", on) : paint(style, "dim", off)))
      .join(" "),
  );
}

function serviceLine(style: Style, service: ServiceState): string {
  if (service === null) return "";
  const dot = glyphs(style).sep;
  if (!service.running) return `${paint(style, "red", "●")} service not running ${paint(style, "dim", `${dot} jarvis start`)}`;
  const devices = service.devices === undefined ? "" : ` ${dot} ${service.devices} device${service.devices === 1 ? "" : "s"}`;
  return `${paint(style, "green", "●")} running on ${service.url.replace(/^https?:\/\//, "")}${paint(style, "dim", devices)}`;
}

function pad(s: string, width: number): string {
  return s + " ".repeat(Math.max(0, width - visibleWidth(s)));
}

const COL = 36;

export function renderHelp(style: Style, opts: { service?: ServiceState; logo?: boolean } = {}): string {
  const dot = glyphs(style).sep;
  const lines: string[] = [];
  const side = [
    "",
    `${paint(style, "bold", "jarvis")} ${paint(style, "dim", VERSION)}`,
    "Drive Claude Code and other coding agents",
    "on this computer from your phone or desktop.",
    "",
    serviceLine(style, opts.service ?? null),
    "",
  ];
  if (opts.logo) {
    markLines(style).forEach((m, i) => lines.push(`  ${m}    ${side[i] ?? ""}`.trimEnd()));
  } else {
    lines.push(`${paint(style, "bold", "jarvis")} ${paint(style, "dim", VERSION)} ${dot} drive Claude Code and other coding agents from your phone`);
    const svc = serviceLine(style, opts.service ?? null);
    if (svc) lines.push(svc);
  }
  lines.push("");
  lines.push(`${paint(style, "bold", "Usage")}  jarvis <command> ${paint(style, "dim", `${dot} command help: jarvis <command> -h ${dot} first run: jarvis setup`)}`);
  for (const g of GROUPS) {
    lines.push("");
    lines.push(paint(style, "ember", g.title));
    for (const c of g.commands) {
      const left = `  ${c.name}${c.args ? ` ${c.args}` : ""}`;
      const name = `  ${paint(style, "bold", c.name)}${c.args ? ` ${paint(style, "dim", c.args)}` : ""}`;
      if (visibleWidth(left) >= COL) {
        lines.push(name);
        lines.push(`${" ".repeat(COL)}${c.summary}`);
      } else lines.push(`${pad(name, COL)}${c.summary}`);
    }
  }
  lines.push("");
  lines.push(paint(style, "dim", `Config: $JARVIS_HOME, ~/.jarvis or $XDG_CONFIG_HOME/jarvis ${dot} No color: NO_COLOR=1 ${dot} No logo: JARVIS_LOGO=off`));
  lines.push(paint(style, "dim", "Docs: https://jarvis.yigito.com"));
  return lines.join("\n");
}

export function renderCommandHelp(style: Style, c: CommandHelp): string {
  const lines: string[] = [];
  lines.push(`${paint(style, "bold", `jarvis ${c.name}`)}${c.args ? ` ${paint(style, "dim", c.args)}` : ""}`);
  lines.push(c.summary.charAt(0).toUpperCase() + c.summary.slice(1) + ".");
  const section = (title: string, rows: ReadonlyArray<readonly [string, string]>) => {
    if (rows.length === 0) return;
    lines.push("", paint(style, "ember", title));
    const width = Math.min(40, Math.max(...rows.map(([l]) => l.length)) + 4);
    rows.forEach(([l, r]) => lines.push(`${pad(`  ${paint(style, "bold", l)}`, width + 2)}${r}`));
  };
  section("Commands", (c.subs ?? []).map(([n, a, s]) => [`${n}${a ? ` ${a}` : ""}`, s] as const));
  section("Options", c.options ?? []);
  if (c.notes?.length) {
    lines.push("", paint(style, "ember", "Notes"));
    c.notes.forEach((n) => lines.push(`  ${n}`));
  }
  if (c.examples?.length) {
    lines.push("", paint(style, "ember", "Examples"));
    c.examples.forEach((e) => lines.push(`  ${paint(style, "dim", "$")} ${e}`));
  }
  return lines.join("\n");
}

/** Closest command name for "did you mean" (edit distance <= 2). */
export function suggest(name: string): string | null {
  let best: { name: string; d: number } | null = null;
  for (const c of ALL_COMMANDS) {
    const d = distance(name, c.name);
    if (d <= 2 && (!best || d < best.d)) best = { name: c.name, d };
  }
  return best?.name ?? null;
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length]!;
}

export function completionScript(shell: string): string | null {
  const names = ALL_COMMANDS.map((c) => c.name).concat("help").join(" ");
  const subs = ALL_COMMANDS.filter((c) => c.subs?.length).map((c) => [c.name, c.subs!.map(([n]) => n).join(" ")] as const);
  if (shell === "zsh") {
    const cases = subs.map(([n, s]) => `    ${n}) compadd -- ${s} ;;`).join("\n");
    return `#compdef jarvis
_jarvis() {
  if (( CURRENT == 2 )); then
    compadd -- ${names}
    return
  fi
  case "\${words[2]}" in
${cases}
    setup) compadd -- --yes --dry-run --install-deps --step ;;
    completion) compadd -- zsh bash ;;
    help) compadd -- ${ALL_COMMANDS.map((c) => c.name).join(" ")} ;;
  esac
}
compdef _jarvis jarvis`;
  }
  if (shell === "bash") {
    const cases = subs.map(([n, s]) => `    ${n}) COMPREPLY=($(compgen -W "${s}" -- "$cur")) ;;`).join("\n");
    return `_jarvis() {
  local cur="\${COMP_WORDS[COMP_CWORD]}"
  if [ "$COMP_CWORD" -eq 1 ]; then
    COMPREPLY=($(compgen -W "${names}" -- "$cur"))
    return
  fi
  case "\${COMP_WORDS[1]}" in
${cases}
    setup) COMPREPLY=($(compgen -W "--yes --dry-run --install-deps --step" -- "$cur")) ;;
    completion) COMPREPLY=($(compgen -W "zsh bash" -- "$cur")) ;;
    help) COMPREPLY=($(compgen -W "${ALL_COMMANDS.map((c) => c.name).join(" ")}" -- "$cur")) ;;
  esac
}
complete -F _jarvis jarvis`;
  }
  return null;
}

/** Quick look at the local service for the help header (never slows help down by much). */
export async function probeService(port: number | null, timeoutMs = 400): Promise<ServiceState> {
  if (port === null) return { running: false };
  const url = `http://127.0.0.1:${port}`;
  try {
    const res = await fetch(`${url}/v1/health`, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok ? { running: true, url } : { running: false };
  } catch {
    return { running: false };
  }
}
