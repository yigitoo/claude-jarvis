import type { ReactNode } from "react";
import { ApiError } from "../../shared/api";
import { HTTP_TOO_MANY } from "../../shared/api/errors";
import { ReachabilityHelp } from "./components/ReachabilityHelp";

const BAD_CODE_STATUSES = new Set([400, 401, 404, 410]);

export function pairErrorCopy(err: unknown): { title: string; body: ReactNode } {
  if (!(err instanceof ApiError)) return { title: "Pairing failed", body: "Something unexpected happened. Try again." };
  if (err.isNetwork) return { title: "Can't reach your computer", body: <ReachabilityHelp /> };
  if (err.status === HTTP_TOO_MANY) return { title: "Too many attempts", body: "Wait a minute, then try again." };
  if (err.status !== null && BAD_CODE_STATUSES.has(err.status)) {
    return { title: "That code didn't work", body: "Codes are single-use and expire after 5 minutes. Run jarvis pair on your computer for a fresh one." };
  }
  return { title: "Pairing failed", body: err.message };
}
