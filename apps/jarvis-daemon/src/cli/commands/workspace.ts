import { parseArgs } from "node:util";
import { requireArg, table, UsageError, type CommandHandler } from "../io.js";

const USAGE = "usage: jarvis workspace add <path> [--name <name>] | list | remove <id|path>";

/** Workspaces (allow-listed project folders) can only be managed here, on the computer. */
export const workspaceCommand: CommandHandler = async (args, { io, config }) => {
  const [sub, ...rest] = args;
  switch (sub) {
    case "add": {
      const { values, positionals } = parseArgs({ args: rest, options: { name: { type: "string" } }, allowPositionals: true });
      const ws = config.addWorkspace(requireArg(positionals, 0, USAGE), values.name);
      io.out(`Added workspace "${ws.name}" (${ws.id}) -> ${ws.path}`);
      return 0;
    }
    case "list":
    case undefined: {
      const list = config.get().workspaces;
      if (list.length === 0) io.out("No workspaces. Add one: jarvis workspace add <path>");
      else table([["ID", "NAME", "PATH"], ...list.map((w) => [w.id, w.name, w.host ? `${w.host}:${w.path}` : w.path])]).forEach((l) => io.out(l));
      return 0;
    }
    case "remove": {
      const ws = config.removeWorkspace(requireArg(rest, 0, USAGE));
      io.out(`Removed workspace ${ws.id}`);
      return 0;
    }
    default:
      throw new UsageError(USAGE);
  }
};
