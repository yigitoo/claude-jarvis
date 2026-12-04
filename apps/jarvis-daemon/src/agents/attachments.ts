import { rmSync } from "node:fs";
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

/** Prompt preamble for materialized attachments, plus the cleanup that removes the files again. */
export interface MaterializedAttachments {
  preamble: string;
  cleanup(): void;
}

/**
 * CLI agents cannot take inline images: write them under <workspace>/.jarvis/tmp for the
 * duration of the run and return a prompt preamble that references them. Call cleanup()
 * when the CLI exits so no attachment is left in the project (ask mode promises no disk changes).
 */
export function materializeAttachments(cwd: string, taskId: string, attachments: readonly Attachment[]): MaterializedAttachments {
  const files: string[] = [];
  const cleanup = (): void => {
    for (const f of files) rmSync(f, { force: true });
  };
  if (attachments.length === 0) return { preamble: "", cleanup };
  const lines = attachments.map((a, i) => {
    const rel = join(...WORKSPACE_TMP_DIR, `${taskId}-${i + 1}.${EXTENSIONS[a.mediaType]}`);
    const abs = join(cwd, rel);
    writeFileAtomic(abs, Buffer.from(a.dataBase64, "base64"));
    files.push(abs);
    return `- ${rel}${a.caption ? ` (${a.caption})` : ""}`;
  });
  return { preamble: `The user attached ${attachments.length} image(s); look at them:\n${lines.join("\n")}\n\n`, cleanup };
}
