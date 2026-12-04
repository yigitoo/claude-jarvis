import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { writeFileAtomic } from "../util/fs.js";

const ADMIN_SECRET_BYTES = 32;

/** Fresh admin secret on every daemon start (0600 file in the config dir). */
export function rotateAdminSecret(file: string): string {
  const secret = randomBytes(ADMIN_SECRET_BYTES).toString("base64url");
  writeFileAtomic(file, secret + "\n");
  return secret;
}

export function readAdminSecret(file: string): string | null {
  return existsSync(file) ? readFileSync(file, "utf8").trim() || null : null;
}
