import type { Context } from "hono";
import type { z, ZodTypeAny } from "zod";
import { ProblemCode, ServiceError } from "../errors.js";

/** Thrown with the zod error so the error mapper can render a 422 problem. */
export class ValidationError extends ServiceError {
  constructor(readonly zodError: z.ZodError) {
    super(422, ProblemCode.validation, "Validation failed", zodError.issues.map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`).join("; "));
  }
}

export async function jsonBody<S extends ZodTypeAny>(c: Context, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ServiceError(400, ProblemCode.badRequest, "Invalid JSON body");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ValidationError(parsed.error);
  return parsed.data as z.infer<S>;
}

export function query<S extends ZodTypeAny>(c: Context, schema: S): z.infer<S> {
  const parsed = schema.safeParse(c.req.query());
  if (!parsed.success) throw new ValidationError(parsed.error);
  return parsed.data as z.infer<S>;
}

export function param<S extends ZodTypeAny>(c: Context, name: string, schema: S): z.infer<S> {
  const parsed = schema.safeParse(c.req.param(name));
  if (!parsed.success) throw new ValidationError(parsed.error);
  return parsed.data as z.infer<S>;
}
