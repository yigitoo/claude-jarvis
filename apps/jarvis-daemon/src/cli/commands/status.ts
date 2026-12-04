import { AdminClient } from "../../admin/client.js";
import { AdminStatusSchema, adminRoutes } from "../../admin/contract.js";
import type { CommandHandler } from "../io.js";

export const statusCommand: CommandHandler = async (_args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  if (!(await admin.isRunning())) {
    io.out("Jarvis daemon: not running (start with `jarvis start`).");
    io.out(`Config: ${config.paths.home}`);
    return 1;
  }
  const s = await admin.request("GET", adminRoutes.status, AdminStatusSchema);
  io.out(`Jarvis daemon ${s.version}: running (pid ${s.pid}) on 127.0.0.1:${s.port}`);
  if (s.userName) io.out(`User: ${s.userName}`);
  io.out(`Name: ${s.name}   Public URL: ${s.publicUrl ?? "(not set; tailscale auto-detect or http://127.0.0.1)"}`);
  io.out(`Devices: ${s.devices}   Live connections: ${s.sseClients}`);
  io.out(`Tasks: ${s.tasks.running} running, ${s.tasks.queued} queued, ${s.tasks.total} total   Pending approvals: ${s.pendingApprovals}`);
  return 0;
};
