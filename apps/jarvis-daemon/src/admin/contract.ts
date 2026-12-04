import { z } from "zod";
import { DeviceSchema, IdSchema, SpeechModelIdSchema } from "@superskill/protocol";

/**
 * Local admin API (CLI -> running daemon over 127.0.0.1). Not part of the phone protocol:
 * only reachable from loopback, never through a proxy, and only with the admin secret
 * stored 0600 in the config dir.
 */
export const ADMIN_HEADER = "x-jarvis-admin";

/** Every admin route lives under this prefix (never shadowed by the PWA fallback). */
export const ADMIN_PREFIX = "/_admin";

export const adminRoutes = {
  pairCode: `${ADMIN_PREFIX}/pair-code`,
  status: `${ADMIN_PREFIX}/status`,
  devices: `${ADMIN_PREFIX}/devices`,
  revokeDevice: `${ADMIN_PREFIX}/devices/:id`,
  artifactChanged: `${ADMIN_PREFIX}/artifacts/:id/changed`,
  speechStatus: `${ADMIN_PREFIX}/speech/status`,
  speechTranscribe: `${ADMIN_PREFIX}/speech/transcriptions`,
  speechDownload: `${ADMIN_PREFIX}/speech/models/:id/download`,
  ttsStatus: `${ADMIN_PREFIX}/speech/tts/status`,
  ttsSynthesize: `${ADMIN_PREFIX}/speech/tts`,
} as const;

export const PairCodeResponseSchema = z.object({ code: z.string(), url: z.string(), expiresAt: z.string() });
export type PairCodeResponse = z.infer<typeof PairCodeResponseSchema>;

export const AdminStatusSchema = z.object({
  name: z.string(),
  /** From config user.name (local only); optional so older daemons still parse. */
  userName: z.string().nullable().optional(),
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

export const adminSpeechDownloadPath = (id: string): string => adminRoutes.speechDownload.replace(":id", encodeURIComponent(SpeechModelIdSchema.parse(id)));
