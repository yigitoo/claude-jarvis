import { locationHint } from "../../environments/environments";
import { useState } from "react";
import { Code2, Ellipsis, ImageIcon, Paperclip, Pencil, Users } from "lucide-react";
import { useLocation } from "wouter";
import type { Workspace } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { InlineRename } from "../../../shared/ui/InlineRename";
import { Menu } from "../../../shared/ui/Menu";
import { projectIcon } from "../icons";
import { useManageProject } from "../useManageProject";

/** A workspace as a row: icon, name, path, last activity, and a "..." menu to customise it. */
export function ProjectRow({
  workspace,
  current,
  lastAt,
  now,
  onOpen,
  onCustomize,
}: {
  workspace: Workspace;
  current: boolean;
  lastAt?: string;
  now: number;
  onOpen: () => void;
  onCustomize: (section: "icon" | "files") => void;
}) {
  const manage = useManageProject();
  const [renaming, setRenaming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [, navigate] = useLocation();
  const Icon = projectIcon(workspace.icon);
  const files = workspace.contextFiles?.length ?? 0;
  const icon = <Icon className={cx("size-5.5 shrink-0", current ? "text-signal" : "text-muted")} strokeWidth={1.5} aria-hidden="true" />;

  if (renaming)
    return (
      <div className="flex min-h-16 items-center gap-4 rounded-md bg-surface-2 px-3 pointer-fine:min-h-13">
        {icon}
        <InlineRename value={workspace.name} label="Project name" className="w-full text-base" onSave={(n) => manage.rename(workspace, n)} onDone={() => setRenaming(false)} />
      </div>
    );

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onOpen}
        aria-current={current ? "true" : undefined}
        className="pressable flex min-h-16 w-full items-center gap-4 rounded-md px-3 pr-14 text-left hover:bg-surface-2 pointer-fine:min-h-13"
      >
        {icon}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-base">{workspace.name}</span>
          <span className="truncate font-mono text-xs text-subtle">
            {locationHint(workspace)}
            {files ? <span className="font-sans"> · {files === 1 ? "1 file" : `${files} files`}</span> : null}
          </span>
        </span>
        {lastAt ? (
          <time dateTime={lastAt} className="shrink-0 font-mono text-xs text-subtle tabular-nums pointer-fine:group-hover:invisible pointer-fine:group-focus-within:invisible">
            {shortAgo(lastAt, now)}
          </time>
        ) : null}
      </button>
      <span className={cx("absolute top-1/2 right-2 -translate-y-1/2", menuOpen ? "opacity-100" : "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100")}>
        <Menu
          label={`More for ${workspace.name}`}
          placement="down"
          onOpenChange={setMenuOpen}
          items={[
            { label: "Open in editor", icon: Code2, onSelect: () => navigate(`/code/${encodeURIComponent(workspace.id)}`) },
            { label: "Rename", icon: Pencil, onSelect: () => setRenaming(true) },
            { label: "Change icon", icon: ImageIcon, onSelect: () => onCustomize("icon") },
            { label: "Context files", icon: Paperclip, onSelect: () => onCustomize("files") },
            // The sheet opened at files starts with "Shared with".
            { label: "Share", icon: Users, onSelect: () => onCustomize("files") },
          ]}
          trigger={<Ellipsis className="size-4" strokeWidth={2} aria-hidden="true" />}
          triggerClassName="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-fg pointer-fine:size-8"
        />
      </span>
    </div>
  );
}
