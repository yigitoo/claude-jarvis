import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { useRef } from "react";
import { Paperclip, X } from "lucide-react";
import { FileIcon } from "../../code/fileIcons";
import type { Workspace } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { Sheet } from "../../../shared/ui/Sheet";
import { projectIcons } from "../icons";
import { useManageProject } from "../useManageProject";
import { ProjectMembers } from "./ProjectMembers";

const kb = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Project settings: its icon and the files the agent reads on every task in it. */
export function ProjectSheet({ workspace, section, onClose }: { workspace: Workspace | null; section: "icon" | "files"; onClose: () => void }) {
  const manage = useManageProject();
  const input = useRef<HTMLInputElement>(null);
  const w = workspace;
  const files = w?.contextFiles ?? [];
  const current = w?.icon ?? "folder";
  return (
    <Sheet open={w !== null} onClose={onClose} title={w ? w.name : "Project"} description={w?.path}>
      {w ? (
        <div className="flex flex-col gap-7 px-1 pb-2">
          <section aria-labelledby="project-icon" className={cx(section === "files" && "order-2")}>
            <h3 id="project-icon" className="mb-2.5 px-2 text-sm font-medium">Icon</h3>
            <div role="radiogroup" aria-label="Project icon" className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
              {Object.entries(projectIcons).map(([key, Icon]) => {
                const on = key === current;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={key}
                    title={key}
                    onClick={() => manage.setIcon(w, key === "folder" ? null : key)}
                    className={cx(
                      "pressable flex aspect-square items-center justify-center rounded-lg transition-colors duration-100",
                      on ? "bg-signal-soft text-signal ring-1 ring-signal/40" : "text-muted hover:bg-surface-2 hover:text-fg",
                    )}
                  >
                    <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </section>

          <ProjectMembers workspace={w} />

          <section aria-labelledby="project-files">
            <div className="mb-1.5 flex items-center justify-between gap-3 px-2">
              <h3 id="project-files" className="text-sm font-medium">Context files</h3>
              <Button size="sm" variant="secondary" loading={manage.uploading} onClick={() => input.current?.click()}>
                <Paperclip className="size-3.5" strokeWidth={2} aria-hidden="true" />
                Add files
              </Button>
              <input
                ref={input}
                type="file"
                multiple
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  manage.addFiles(w, [...(e.target.files ?? [])]);
                  e.target.value = "";
                }}
              />
            </div>
            <p className="mb-3 px-2 text-xs leading-relaxed text-muted">Briefs, specs, notes. The agent reads them on every task in this project. Up to 2 MB each; they stay on the computer.</p>
            {files.length ? (
              <ul className="flex flex-col">
                {files.map((f) => (
                  <li key={f.name} className="group flex min-h-11 items-center gap-3 rounded-md px-2 hover:bg-surface-2 pointer-fine:min-h-9">
                    <FileIcon name={f.name} />
                    <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
                    <span className="shrink-0 font-mono text-xs text-subtle tabular-nums">{kb(f.size)}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => deleteAfterConfirm({ title: `Remove "${f.name}"?`, description: "The agent stops reading it in this project.", confirmLabel: "Remove" }, () => manage.removeFile(w, f.name))}
                      className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-danger-text pointer-fine:size-8"
                    >
                      <X className="size-4" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <button
                type="button"
                onClick={() => input.current?.click()}
                className="pressable flex w-full flex-col items-center gap-1 rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted hover:bg-surface-2"
              >
                <Paperclip className="size-5" strokeWidth={1.5} aria-hidden="true" />
                No files yet. Add one.
              </button>
            )}
          </section>
        </div>
      ) : null}
    </Sheet>
  );
}
