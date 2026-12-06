import type { Context } from "hono";
import type { Problem } from "@superskill/protocol";
import type { ZodError } from "zod";
import { ProblemCode, ServiceError, type ProblemCodeValue } from "../errors.js";
import { ConfigError } from "../config/config.js";

export const PROBLEM_CONTENT_TYPE = "application/problem+json";

/** RFC 9457 problem+json response. */
export function problem(c: Context, status: number, code: ProblemCodeValue, title: string, detail?: string, headers: Record<string, string> = {}): Response {
  const body: Problem = { type: "about:blank", title, status, code, instance: c.req.path, ...(detail ? { detail } : {}) };
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": PROBLEM_CONTENT_TYPE, "Cache-Control": "no-store", ...headers } });
}

export function zodProblem(c: Context, err: ZodError): Response {
  const detail = err.issues.map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`).join("; ");
  return problem(c, 422, ProblemCode.validation, "Validation failed", detail);
}

/** Global error mapper: domain errors -> their problem, everything else -> opaque 500. */
export function errorToProblem(err: Error, c: Context): Response {
  if (err instanceof ServiceError) return problem(c, err.status, err.code, err.title, err.message === err.title ? undefined : err.message);
  // A hand-edited config.json that no longer parses: say so instead of "Internal error" everywhere.
  if (err instanceof ConfigError) return problem(c, 503, ProblemCode.configInvalid, "Jarvis's settings file is invalid", err.message);
  console.error(`[jarvis] unhandled error on ${c.req.method} ${c.req.path}:`, err);
  return problem(c, 500, ProblemCode.internal, "Internal error");
}
