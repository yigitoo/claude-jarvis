import { AdminClient } from "../../admin/client.js";
import { AdminStatusSchema, adminRoutes } from "../../admin/contract.js";
import { SchedulesSchema } from "@superskill/protocol";
import type { CommandHandler } from "../io.js";
import { localStamp } from "./devices.js";

export const statusCommand: CommandHandler = async (_args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  if (!(await admin.isRunning())) {
    io.out("Jarvis daemon: not running (start with `jarvis start`; if the service keeps stopping, see `jarvis logs`).");
    io.out(`Config: ${config.paths.home}`);
    return 1;
  }
  const s = await admin.request("GET", adminRoutes.status, AdminStatusSchema);
  io.out(`Jarvis daemon ${s.version}: running (pid ${s.pid}) on 127.0.0.1:${s.port}`);
  if (s.userName) io.out(`User: ${s.userName}`);
  const reach = s.publicUrl ?? (s.reachableAt && !/^http:\/\/127\.0\.0\.1/.test(s.reachableAt) ? `${s.reachableAt} (detected)` : "this computer only; set publicUrl or run tailscale serve");
  io.out(`Name: ${s.name}   Reachable at: ${reach}`);
  io.out(`Devices: ${s.devices}   Live connections: ${s.sseClients}`);
  io.out(`Tasks: ${s.tasks.running} running, ${s.tasks.queued} queued, ${s.tasks.total} total   Pending approvals: ${s.pendingApprovals}${s.pendingApprovals ? " (jarvis approvals)" : ""}`);
  // The next scheduled run, if any (older daemons have no schedules route: skip quietly).
  const schedules = await admin.request("GET", adminRoutes.schedules, SchedulesSchema).catch(() => null);
  if (schedules?.length) {
    const next = schedules.filter((x) => x.enabled && x.nextRunAt).sort((a, b) => a.nextRunAt!.localeCompare(b.nextRunAt!))[0];
    const paused = schedules.filter((x) => !x.enabled).length;
    io.out(`Schedules: ${schedules.length}${paused ? ` (${paused} paused)` : ""}${next ? `   Next: "${next.title}" at ${localStamp(next.nextRunAt!)}` : ""}`);
  }
  return 0;
};
