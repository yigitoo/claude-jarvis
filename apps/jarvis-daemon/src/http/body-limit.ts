import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { ProblemCode } from "../errors.js";
import { problem } from "./problem.js";

/** Request body cap answered with a 413 problem. */
export const limitBody = (maxSize: number): MiddlewareHandler => bodyLimit({ maxSize, onError: (c) => problem(c, 413, ProblemCode.payloadTooLarge, "Request too large") });
