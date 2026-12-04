import { ConfigSchema } from "../../config/schema.js";
import { requireArg, UsageError, type CommandHandler } from "../io.js";

const SETTABLE = ["name", "port", "publicUrl", "defaultAgent", "autoApproveMedium", "model", "maxTurns", "approvalTimeoutMs"] as const;
/** Nested keys, written as `section.field`: what you are called, and the dictation language (`auto`, `tr`, `en`, ...). */
const NESTED = ["user.name", "speech.language"] as const;
type Settable = (typeof SETTABLE)[number];
const USAGE = `usage: jarvis config get [key] | set <key> <value>   (keys: ${[...SETTABLE, ...NESTED].join(", ")})`;

function coerce(raw: string): unknown {
  if (raw === "null") return null;
  if (raw === "true" || raw === "false") return raw === "true";
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

export const configCommand: CommandHandler = async (args, { io, config }) => {
  const [sub, key] = args;
  if (sub === "get" || sub === undefined) {
    const cfg = config.get();
    io.out(JSON.stringify(key ? cfg[key as keyof typeof cfg] : cfg, null, 2));
    return 0;
  }
  if (sub !== "set") throw new UsageError(USAGE);
  const k = requireArg(args, 1, USAGE);
  if ((NESTED as readonly string[]).includes(k)) {
    const [section, field] = k.split(".") as ["user" | "speech", string];
    const raw = requireArg(args, 2, USAGE);
    const cfg = config.get();
    const next = ConfigSchema.parse({ ...cfg, [section]: { ...cfg[section], [field]: raw } });
    config.save(next);
    io.out(`${k} = ${JSON.stringify((next[section] as Record<string, unknown>)[field])}`);
    return 0;
  }
  if (!SETTABLE.includes(k as Settable)) throw new UsageError(USAGE);
  const v = coerce(requireArg(args, 2, USAGE));
  const next = ConfigSchema.parse({ ...config.get(), [k]: k === "publicUrl" && typeof v === "string" ? v.replace(/\/+$/, "") : v });
  config.save(next);
  io.out(`${k} = ${JSON.stringify(next[k as Settable])}`);
  return 0;
};
