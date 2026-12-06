import { AdminClient } from "../../admin/client.js";
import { AdminDeviceListSchema, adminPath, adminRoutes } from "../../admin/contract.js";
import { JarvisDb } from "../../db/database.js";
import { DeviceStore } from "../../security/devices.js";
import { requireArg, table, type CommandHandler } from "../io.js";

/** "2026-12-06 04:09" in this computer's time zone. */
export function localStamp(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Active pairings of a name that paired again and was seen more recently: likely unused. */
export function olderPairingIds(list: readonly { id: string; name: string; createdAt: string; lastSeenAt: string | null; revokedAt: string | null }[]): Set<string> {
  const seen = (d: (typeof list)[number]) => d.lastSeenAt ?? d.createdAt;
  const active = list.filter((d) => !d.revokedAt);
  const newest = new Map<string, (typeof list)[number]>();
  for (const d of active) if (!newest.has(d.name) || seen(d) > seen(newest.get(d.name)!)) newest.set(d.name, d);
  return new Set(active.filter((d) => newest.get(d.name) !== d).map((d) => d.id));
}

/** The device table straight from the database, when the daemon isn't running. */
function withDevices<T>(file: string, fn: (s: DeviceStore) => T): T {
  const db = new JarvisDb(file);
  try {
    return fn(new DeviceStore(db));
  } finally {
    db.close();
  }
}

/** `jarvis devices [revoke <id>]`: via the daemon when running (so live streams are cut), else on disk. */
export const devicesCommand: CommandHandler = async (args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  const running = await admin.isRunning();
  if (args[0] === "revoke") {
    const id = requireArg(args, 1, "usage: jarvis devices revoke <deviceId>");
    if (running) await admin.request("DELETE", adminPath(adminRoutes.revokeDevice, id), null);
    else if (!withDevices(config.paths.db, (s) => s.revoke(id))) throw new Error(`No active device ${id}`);
    io.out(`Revoked ${id}. Its token no longer works.`);
    return 0;
  }
  const list = running ? await admin.request("GET", adminRoutes.devices, AdminDeviceListSchema) : withDevices(config.paths.db, (s) => s.list(true));
  if (list.length === 0) {
    io.out("No paired devices. Run `jarvis pair`.");
    return 0;
  }
  const older = olderPairingIds(list);
  const rows = list.map((d) => [d.id, d.userId ?? "-", d.name, localStamp(d.createdAt), d.lastSeenAt ? localStamp(d.lastSeenAt) : "never", d.revokedAt ? "revoked" : older.has(d.id) ? "active (older pairing)" : "active"]);
  table([["ID", "USER", "NAME", "PAIRED", "LAST SEEN", "STATE"], ...rows]).forEach((l) => io.out(l));
  if (older.size) io.out(`\n${older.size} older pairing${older.size === 1 ? "" : "s"}: the same device paired again later. Sign one out: jarvis devices revoke <id>`);
  return 0;
};
