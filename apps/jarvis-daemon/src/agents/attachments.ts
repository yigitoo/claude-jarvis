import { join } from "node:path";
import type { Attachment } from "@superskill/protocol";
import { writeFileAtomic } from "../util/fs.js";

const EXTENSIONS: Record<Attachment["mediaType"], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Workspace-relative folder for files handed to CLI agents (git-ignorable). */
export const WORKSPACE_TMP_DIR = [".jarvis", "tmp"] as const;

/**
 * CLI agents cannot take inline images: write them under <workspace>/.jarvis/tmp
 * and return a prompt preamble that references the files.
 */
export function materializeAttachments(cwd: string, taskId: string, attachments: readonly Attachment[]): string {
  if (attachments.length === 0) return "";
  const lines = attachments.map((a, i) => {
    const rel = join(...WORKSPACE_TMP_DIR, `${taskId}-${i + 1}.${EXTENSIONS[a.mediaType]}`);
    writeFileAtomic(join(cwd, rel), Buffer.from(a.dataBase64, "base64"));
    return `- ${rel}${a.caption ? ` (${a.caption})` : ""}`;
  });
  return `The user attached ${attachments.length} image(s); look at them:\n${lines.join("\n")}\n\n`;
}
