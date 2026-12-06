import { SchedulesSchema, ScheduleSchema, TaskSchema, type Schedule } from "@superskill/protocol";
import { AdminClient } from "../../admin/client.js";
import { adminPath, adminRoutes } from "../../admin/contract.js";
import { readJsonChecked } from "../../util/fs.js";
import { requireArg, table, UsageError, type CommandHandler } from "../io.js";
import { localStamp } from "./devices.js";

const USAGE = "usage: jarvis schedule [list] | run <id> | pause <id> | resume <id>";
const DAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

/** "Weekdays 08:30", "Mondays 10:00", "Hourly at :15". */
export function scheduleWhen(s: Pick<Schedule, "repeat" | "time" | "weekday">): string {
  if (s.repeat === "hourly") return `Hourly at :${s.time.slice(3)}`;
  if (s.repeat === "weekly") return `${DAYS[s.weekday]} ${s.time}`;
  return `${s.repeat === "daily" ? "Daily" : "Weekdays"} ${s.time}`;
}

/** `jarvis schedule`: the app's schedules from the terminal. Changes go through the running daemon. */
export const scheduleCommand: CommandHandler = async (args, { io, config }) => {
  const [sub = "list", id] = args;
  const admin = new AdminClient(config.paths);
  const running = await admin.isRunning();
  if (sub === "list") {
    const list = running ? await admin.request("GET", adminRoutes.schedules, SchedulesSchema) : readJsonChecked(config.paths.schedules, SchedulesSchema, [], () => undefined);
    if (list.length === 0) {
      io.out("Nothing scheduled. Add one in the app: Scheduled > New schedule.");
      return 0;
    }
    const rows = list.map((s) => [s.id, s.title, scheduleWhen(s), s.mode, s.enabled ? ((s.nextRunAt ? localStamp(s.nextRunAt) : "-")) : "paused"]);
    table([["ID", "TITLE", "WHEN", "MODE", "NEXT"], ...rows]).forEach((l) => io.out(l));
    return 0;
  }
  if (sub !== "run" && sub !== "pause" && sub !== "resume") throw new UsageError(USAGE);
  requireArg(args, 1, USAGE);
  if (!running) throw new Error("The daemon is not running. Start it with `jarvis start`.");
  if (sub === "run") {
    const task = await admin.request("POST", adminPath(adminRoutes.runSchedule, id!), TaskSchema);
    io.out(`Started ${task.id}: ${task.title}`);
    return 0;
  }
  const s = await admin.request("PATCH", adminPath(adminRoutes.schedule, id!), ScheduleSchema, { body: new TextEncoder().encode(JSON.stringify({ enabled: sub === "resume" })), contentType: "application/json" });
  io.out(s.enabled ? `Resumed "${s.title}". Next run: ${(s.nextRunAt ? localStamp(s.nextRunAt) : "-")}` : `Paused "${s.title}".`);
  return 0;
};
