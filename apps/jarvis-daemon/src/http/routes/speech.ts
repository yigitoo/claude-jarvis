import type { Context, Handler, Hono } from "hono";
import { SPEECH_UPLOAD_MAX_BYTES, SpeechModelIdSchema, TranscriptionQuerySchema } from "@superskill/protocol";
import { unsupportedAudio } from "../../speech/errors.js";
import { limitBody } from "../body-limit.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { param, query } from "../validate.js";

/** WAV media types browsers and recorders send; a missing type is accepted and sniffed. */
const WAV_TYPES = new Set(["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave", "application/octet-stream"]);

export const speechBodyLimit = limitBody(SPEECH_UPLOAD_MAX_BYTES);

async function readWav(c: Context): Promise<Uint8Array> {
  const type = c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type && !WAV_TYPES.has(type)) throw unsupportedAudio(`Send the recording as audio/wav, not ${type}.`);
  return new Uint8Array(await c.req.arrayBuffer());
}

/** Speech handlers, shared by the device-authenticated /v1 routes and the CLI's /_admin routes. */
export function speechHandlers(d: HttpDeps): Record<"status" | "transcribe" | "download", Handler<AppEnv>> {
  return {
    status: async (c) => c.json(await d.speech.status()),
    transcribe: async (c) => {
      const q = query(c, TranscriptionQuerySchema);
      return c.json(await d.speech.transcribe(await readWav(c), q, c.req.raw.signal));
    },
    download: (c) => c.json(d.speech.startDownload(param(c, "id", SpeechModelIdSchema)), 202),
  };
}

export function registerSpeech(app: Hono<AppEnv>, d: HttpDeps): void {
  const h = speechHandlers(d);
  const status = routeOf("speechStatus");
  app.on(status.method, status.path, h.status);

  const transcribe = routeOf("transcribe");
  app.on(transcribe.method, transcribe.path, speechBodyLimit, h.transcribe);

  // Downloads only pinned catalog files (never a caller-supplied URL), so any paired device may start one,
  // like revoking a device. The CLI uses the same handler through the local admin API.
  const download = routeOf("downloadSpeechModel");
  app.on(download.method, download.path, h.download);
}
