import { doctorChecks, type Level } from "../checks.js";
import type { CommandHandler } from "../io.js";

const ICON: Record<Level, string> = { ok: "[ok]  ", warn: "[warn]", fail: "[FAIL]" };

export const doctorCommand: CommandHandler = async (_args, { io, config }) => {
  const checks = await doctorChecks(config);
  checks.forEach((c) => io.out(`${ICON[c.level]} ${c.label}: ${c.detail}`));
  return checks.some((c) => c.level === "fail") ? 1 : 0;
};
