import type { QueryClient } from "@tanstack/react-query";
import type { JarvisEvent } from "@superskill/protocol";

export interface EventContext {
  qc: QueryClient;
  /** This device's id, to tell our own tasks from others'. */
  deviceId: string | null;
}

/** A feature's reaction to live events. Register new ones in app/eventHandlers.ts. */
export type EventHandler = (event: JarvisEvent, ctx: EventContext) => void;

/** Called after a reconnect, when the replay may have missed something. */
export type ResyncHandler = (qc: QueryClient) => void;
