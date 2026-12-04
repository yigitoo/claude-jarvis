import type { HttpBindings } from "@hono/node-server";
import type { DeviceRecord } from "../security/devices.js";

/** Hono environment: node bindings + per-request variables set by middleware. */
export interface AppEnv {
  Bindings: Partial<HttpBindings>;
  Variables: {
    device: DeviceRecord;
    ip: string;
    /** Set by handlers for the audit log. */
    auditTaskId: string | undefined;
  };
}
