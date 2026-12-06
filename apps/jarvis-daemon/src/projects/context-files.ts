import { ProblemCode, ServiceError } from "../errors.js";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { WorkspaceFile } from "@superskill/protocol";

/** Text files are inlined into the agent's context up to these sizes; the rest are listed by path. */
const INLINE_FILE_CHARS = 12_000;
const INLINE_TOTAL_CHARS = 32_000;
const TEXT_EXT = /\.(md|markdown|txt|json|ya?ml|toml|csv|tsv|xml|html?|css|[cm]?[jt]sx?|py|rb|go|rs|java|kt|swift|sh|sql|env\.example|ini|cfg|log)$/i;

/** Context files the user attached to a project in the app, kept in ~/.jarvis/projects/<id>/context. */
/** Every file goes into each task's prompt: a handful is useful, hundreds would fill the disk and the context. */
export const MAX_CONTEXT_FILES = 20;

export class ProjectFiles {
  constructor(private readonly dir: string) {}

  private folder(workspaceId: string): string {
    return join(this.dir, workspaceId, "context");
  }

  list(workspaceId: string): WorkspaceFile[] {
    const dir = this.folder(workspaceId);
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((n) => !n.startsWith("."))
      .map((name) => {
        const st = statSync(join(dir, name));
        return { name, size: st.size, addedAt: st.mtime.toISOString() };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  add(workspaceId: string, name: string, bytes: Buffer): void {
    // A dot file would be stored but never listed, so it could never be removed from the app.
    if (name.startsWith(".")) throw new ServiceError(422, ProblemCode.validation, "Invalid file name", "Context file names can't start with a dot.");
    const existing = this.list(workspaceId);
    if (!existing.some((f) => f.name === name) && existing.length >= MAX_CONTEXT_FILES) {
      throw new ServiceError(422, ProblemCode.validation, "Too many context files", `A project keeps up to ${MAX_CONTEXT_FILES} context files. Remove one first.`);
    }
    const dir = this.folder(workspaceId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), bytes);
  }

  /** false when there was no such file. */
  remove(workspaceId: string, name: string): boolean {
    const file = join(this.folder(workspaceId), name);
    if (!existsSync(file)) return false;
    rmSync(file);
    return true;
  }

  /** The block added to the agent's system prompt for a task in this project ("" when none). */
  context(workspaceId: string): string {
    const files = this.list(workspaceId);
    if (files.length === 0) return "";
    const dir = this.folder(workspaceId);
    let budget = INLINE_TOTAL_CHARS;
    const parts = files.map((f) => {
      const path = join(dir, f.name);
      if (!TEXT_EXT.test(f.name) || budget <= 0) return `- ${path}`;
      const text = readFileSync(path, "utf8").slice(0, Math.min(INLINE_FILE_CHARS, budget));
      budget -= text.length;
      return `<file name="${f.name}" path="${path}">\n${text}\n</file>`;
    });
    return `Project context files the user attached to this project (use them when relevant):\n${parts.join("\n")}`;
  }
}
