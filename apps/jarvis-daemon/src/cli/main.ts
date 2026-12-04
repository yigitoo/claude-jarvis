import { ConfigStore } from "../config/config.js";
import { resolveJarvisHome } from "../config/paths.js";
import { errorMessage } from "../errors.js";
import { VERSION } from "../version.js";
import { actionCommand } from "./commands/action.js";
import { brainCommand } from "./commands/brain.js";
import { configCommand } from "./commands/config.js";
import { devicesCommand } from "./commands/devices.js";
import { doctorCommand } from "./commands/doctor.js";
import { mcpCommand } from "./commands/mcp.js";
import { pairCommand } from "./commands/pair.js";
import { setupCommand } from "./commands/setup.js";
import { speechCommand } from "./commands/speech.js";
import { startCommand } from "./commands/start.js";
import { statusCommand } from "./commands/status.js";
import { workspaceCommand } from "./commands/workspace.js";
import { processIO, UsageError, type CliIO, type CommandHandler } from "./io.js";

const COMMANDS: Record<string, CommandHandler> = {
  setup: setupCommand,
  start: startCommand,
  pair: pairCommand,
  devices: devicesCommand,
  workspace: workspaceCommand,
  action: actionCommand,
  status: statusCommand,
  doctor: doctorCommand,
  brain: brainCommand,
  mcp: mcpCommand,
  config: configCommand,
  speech: speechCommand,
};

const HELP = `jarvis ${VERSION} - drive Claude Code (and other coding agents) on this computer from your phone

  jarvis setup [--yes] [--dry-run]     guided setup (name, agent, folders, voice, phone, service)
               [--step <name>]         re-run one step
  jarvis start [--port N] [--lan]      run the daemon (127.0.0.1 only unless --lan)
  jarvis pair                          show a one-time QR code to pair a phone
  jarvis devices [revoke <id>]         list or revoke paired devices
  jarvis workspace add <path> [--name] | list | remove <id>
  jarvis action add|list|remove        computer actions (open apps/URLs, media keys, stored tasks)
  jarvis brain search|get|add|backlinks
  jarvis mcp                           stdio MCP server (brain + show_artifact) for any agent
  jarvis config get|set <key> <value>
  jarvis speech status | download [model] | test <file.wav>   local speech-to-text (whisper.cpp)
  jarvis status | doctor

Config dir: $JARVIS_HOME, ~/.jarvis or $XDG_CONFIG_HOME/jarvis`;

export async function main(argv: string[], io: CliIO = processIO): Promise<number> {
  const [name, ...args] = argv;
  if (!name || name === "help" || name === "--help" || name === "-h") {
    io.out(HELP);
    return 0;
  }
  if (name === "--version" || name === "-v") {
    io.out(VERSION);
    return 0;
  }
  const cmd = COMMANDS[name];
  if (!cmd) {
    io.err(`Unknown command "${name}".\n\n${HELP}`);
    return 2;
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
