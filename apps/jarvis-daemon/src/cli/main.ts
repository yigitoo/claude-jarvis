import { ConfigStore } from "../config/config.js";
import { pathsFor, resolveJarvisHome } from "../config/paths.js";
import type { DaemonInfo } from "../daemon/server.js";
import { readJson } from "../util/fs.js";
import { errorMessage } from "../errors.js";
import { VERSION } from "../version.js";
import { actionCommand } from "./commands/action.js";
import { brainCommand } from "./commands/brain.js";
import { configCommand } from "./commands/config.js";
import { devicesCommand } from "./commands/devices.js";
import { scheduleCommand } from "./commands/schedule.js";
import { artifactsCommand } from "./commands/artifacts.js";
import { tasksCommand } from "./commands/tasks.js";
import { approvalsCommand } from "./commands/approvals.js";
import { logsCommand } from "./commands/logs.js";
import { doctorCommand } from "./commands/doctor.js";
import { mcpCommand } from "./commands/mcp.js";
import { pairCommand } from "./commands/pair.js";
import { runCommand } from "./commands/run.js";
import { connectCommand } from "./commands/connect.js";
import { setupCommand } from "./commands/setup.js";
import { speechCommand } from "./commands/speech.js";
import { startCommand } from "./commands/start.js";
import { statusCommand } from "./commands/status.js";
import { workspaceCommand } from "./commands/workspace.js";
import { detectStyle } from "./commands/setup.js";
import { completionScript, findCommand, probeService, renderCommandHelp, renderHelp, suggest } from "./help.js";
import { processIO, UsageError, type CliIO, type CommandHandler } from "./io.js";

const COMMANDS: Record<string, CommandHandler> = {
  setup: setupCommand,
  start: startCommand,
  pair: pairCommand,
  run: runCommand,
  tasks: tasksCommand,
  artifacts: artifactsCommand,
  approvals: approvalsCommand,
  connect: connectCommand,
  devices: devicesCommand,
  schedule: scheduleCommand,
  workspace: workspaceCommand,
  action: actionCommand,
  status: statusCommand,
  logs: logsCommand,
  doctor: doctorCommand,
  brain: brainCommand,
  mcp: mcpCommand,
  config: configCommand,
  speech: speechCommand,
};

/** Help, logo and service line: color and logo only on a real terminal. */
async function printHelp(io: CliIO): Promise<void> {
  const tty = process.stdout.isTTY === true && io === processIO;
  const style = detectStyle(process.env, process.platform, tty);
  const logo = tty && style.unicode && process.env.JARVIS_LOGO !== "off";
  const info = readJson<DaemonInfo | null>(pathsFor(resolveJarvisHome()).daemonInfo, null);
  const service = tty ? await probeService(info?.port ?? null) : null;
  io.out(renderHelp(style, { service, logo }));
}

function commandStyle(io: CliIO) {
  return detectStyle(process.env, process.platform, process.stdout.isTTY === true && io === processIO);
}

export async function main(argv: string[], io: CliIO = processIO): Promise<number> {
  const [name, ...args] = argv;
  if (!name || name === "--help" || name === "-h") {
    await printHelp(io);
    return 0;
  }
  if (name === "help") {
    const topic = args[0] ? findCommand(args[0]) : undefined;
    if (args[0] && !topic) {
      io.err(`Unknown command "${args[0]}". Run \`jarvis help\` for the list.`);
      return 2;
    }
    if (topic) io.out(renderCommandHelp(commandStyle(io), topic));
    else await printHelp(io);
    return 0;
  }
  if (name === "--version" || name === "-v") {
    io.out(VERSION);
    return 0;
  }
  if (name === "completion") {
    const script = completionScript(args[0] ?? "");
    if (!script) {
      io.err('usage: jarvis completion zsh|bash   (add  eval "$(jarvis completion zsh)"  to ~/.zshrc)');
      return 2;
    }
    io.out(script);
    return 0;
  }
  const cmd = COMMANDS[name];
  if (!cmd) {
    const near = suggest(name);
    io.err(`Unknown command "${name}".${near ? ` Did you mean \`jarvis ${near}\`?` : ""} Run \`jarvis help\` for the list.`);
    return 2;
  }
  const topic = findCommand(name);
  if (topic && (args[0] === "-h" || args[0] === "--help" || args[0] === "help")) {
    io.out(renderCommandHelp(commandStyle(io), topic));
    return 0;
  }
  try {
    const config = new ConfigStore(resolveJarvisHome());
    config.init();
    return await cmd(args, { io, config });
  } catch (err) {
    io.err(err instanceof UsageError ? err.message : `jarvis ${name}: ${errorMessage(err)}`);
    return err instanceof UsageError ? 2 : 1;
  }
}
