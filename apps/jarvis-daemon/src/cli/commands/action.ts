import { parseArgs } from "node:util";
import { ActionKindSchema, AgentIdSchema, TaskModeSchema } from "@superskill/protocol";
import { requireArg, table, UsageError, type CommandHandler } from "../io.js";

const USAGE = [
  "usage: jarvis action add <kind> <target> --name <name> [--phrase <p>]... [--confirm]",
  "         kinds: open-app <App Name> | open-url <https://...> | open-path <path in a workspace>",
  "                media <play-pause|next|previous|volume-up|volume-down|mute>",
  "                task <label> --workspace <id> --prompt <text> [--mode ask|plan|build] [--agent <id>]",
  "       jarvis action list | remove <id>",
].join("\n");

function addAction(rest: string[], ctx: Parameters<CommandHandler>[1]): number {
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      name: { type: "string" },
      phrase: { type: "string", multiple: true },
      confirm: { type: "boolean", default: false },
      workspace: { type: "string" },
      prompt: { type: "string" },
      mode: { type: "string" },
      agent: { type: "string" },
    },
  });
  const kind = ActionKindSchema.parse(requireArg(positionals, 0, USAGE));
  const target = requireArg(positionals, 1, USAGE);
  const task =
    kind === "task"
      ? {
          workspaceId: values.workspace ?? "",
          prompt: values.prompt ?? "",
          mode: TaskModeSchema.parse(values.mode ?? "ask"),
          agent: values.agent ? AgentIdSchema.parse(values.agent) : undefined,
        }
      : undefined;
  const a = ctx.config.addAction({ name: values.name ?? target, kind, target, phrases: values.phrase ?? [], confirm: values.confirm, task });
  ctx.io.out(`Added action "${a.name}" (${a.id}, ${a.kind})`);
  return 0;
}

/** Computer actions are defined only here; the phone can list and trigger them. */
export const actionCommand: CommandHandler = async (args, ctx) => {
  const [sub, ...rest] = args;
  if (sub === "add") return addAction(rest, ctx);
  if (sub === "remove") {
    const a = ctx.config.removeAction(requireArg(rest, 0, USAGE));
    ctx.io.out(`Removed action ${a.id}`);
    return 0;
  }
  if (sub !== "list" && sub !== undefined) throw new UsageError(USAGE);
  const list = ctx.config.get().actions;
  if (list.length === 0) ctx.io.out("No actions. Example: jarvis action add open-app Spotify --name Spotify --phrase \"open spotify\"");
  else table([["ID", "KIND", "TARGET", "PHRASES"], ...list.map((a) => [a.id, a.kind, a.target, a.phrases.join(" | ")])]).forEach((l) => ctx.io.out(l));
  return 0;
};
