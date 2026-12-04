import { AdminClient } from "../../admin/client.js";
import { AdminDeviceListSchema, adminPath, adminRoutes } from "../../admin/contract.js";
import { DeviceStore } from "../../security/devices.js";
import { requireArg, table, type CommandHandler } from "../io.js";

/** `jarvis devices [revoke <id>]`: via the daemon when running (so live streams are cut), else on disk. */
export const devicesCommand: CommandHandler = async (args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  const running = await admin.isRunning();
  if (args[0] === "revoke") {
    const id = requireArg(args, 1, "usage: jarvis devices revoke <deviceId>");
    if (running) await admin.request("DELETE", adminPath(adminRoutes.revokeDevice, id), null);
    else if (!new DeviceStore(config.paths.devices).revoke(id)) throw new Error(`No active device ${id}`);
    io.out(`Revoked ${id}. Its token no longer works.`);
    return 0;
  }
  const list = running ? await admin.request("GET", adminRoutes.devices, AdminDeviceListSchema) : new DeviceStore(config.paths.devices).list(true);
  if (list.length === 0) {
    io.out("No paired devices. Run `jarvis pair`.");
    return 0;
  }
  const rows = list.map((d) => [d.id, d.name, d.createdAt.slice(0, 16), d.lastSeenAt?.slice(0, 16) ?? "never", d.revokedAt ? "revoked" : "active"]);
  table([["ID", "NAME", "PAIRED", "LAST SEEN", "STATE"], ...rows]).forEach((l) => io.out(l));
  return 0;
};
