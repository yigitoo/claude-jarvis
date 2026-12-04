import { z } from "zod";
import { DeviceSchema, IdSchema } from "@superskill/protocol";

/**
 * Local admin API (CLI -> running daemon over 127.0.0.1). Not part of the phone protocol:
 * only reachable from loopback, never through a proxy, and only with the admin secret
 * stored 0600 in the config dir.
 */
export const ADMIN_HEADER = "x-jarvis-admin";

export const adminRoutes = {
  pairCode: "/_admin/pair-code",
  status: "/_admin/status",
  devices: "/_admin/devices",
  revokeDevice: "/_admin/devices/:id",
  artifactChanged: "/_admin/artifacts/:id/changed",
} as const;

export const PairCodeResponseSchema = z.object({ code: z.string(), url: z.string(), expiresAt: z.string() });
export type PairCodeResponse = z.infer<typeof PairCodeResponseSchema>;

export const AdminStatusSchema = z.object({
  name: z.string(),
  version: z.string(),
  pid: z.number().int(),
  port: z.number().int(),
  publicUrl: z.string().nullable(),
  devices: z.number().int(),
  tasks: z.object({ running: z.number().int(), queued: z.number().int(), total: z.number().int() }),
  pendingApprovals: z.number().int(),
  sseClients: z.number().int(),
});
export type AdminStatus = z.infer<typeof AdminStatusSchema>;

export const AdminDeviceListSchema = z.array(DeviceSchema.omit({ current: true }).extend({ revokedAt: z.string().nullable() }));

export const adminPath = (template: string, id: string): string => template.replace(":id", encodeURIComponent(IdSchema.parse(id)));
