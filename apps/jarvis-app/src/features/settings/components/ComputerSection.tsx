import { Link } from "wouter";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { cx } from "../../../shared/lib/cx";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toastError } from "../../../shared/toast/toast";
import { InlineRename } from "../../../shared/ui/InlineRename";
import { useHealth } from "../../computer/hooks/useComputer";
import { useStreamStatus } from "../../live/StreamStatusContext";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";
import { Skeleton } from "../../../shared/ui/Skeleton";

const streamText = { idle: "Not connected", connecting: "Connecting", live: "Live", reconnecting: "Reconnecting", unauthorized: "Signed out" } as const;

export function ComputerSection() {
  const health = useHealth();
  const status = useStreamStatus();
  const h = health.data;
  return (
    <SettingsGroup title="Computer">
      {!h ? (
        <div className="py-3">{health.isError ? <p className="text-sm text-danger-text">{health.error.message}</p> : <Skeleton className="h-16" />}</div>
      ) : (
        <>
          <NameRow name={h.name} />
          <SettingsRow label="Connection">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cx("size-1.5 rounded-full", status === "live" ? "bg-signal shadow-[0_0_0_3px_var(--signal-soft)]" : "bg-muted")} />
              <span className={status === "live" ? "text-signal-text" : undefined}>{streamText[status]}</span>
            </span>
          </SettingsRow>
          <SettingsRow label="Jarvis">
            <span className="font-mono tabular-nums">v{h.version}</span> <span className="text-muted">· protocol {h.protocol}</span>
          </SettingsRow>
          {h.brain ? <SettingsRow label="Memory">{h.brain.enabled ? <Link href="/settings/memory" replace className="text-fg underline-offset-2 hover:underline">Manage</Link> : "Off"}</SettingsRow> : null}
        </>
      )}
    </SettingsGroup>
  );
}

/** The computer's name: tap to rename (Enter saves, Escape cancels). */
function NameRow({ name }: { name: string }) {
  const [editing, setEditing] = useState(false);
  const qc = useQueryClient();
  const rename = useMutation({
    mutationFn: (next: string) => api.renameComputer(next),
    onSuccess: (h) => qc.setQueryData(queryKeys.health, h),
    onError: (e) => toastError("Couldn't rename the computer", e),
  });
  const shown = rename.isPending ? (rename.variables ?? name) : name;
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm">
      <span className="text-muted">Name</span>
      {editing ? (
        <InlineRename value={name} label="Computer name" className="w-48 text-right text-sm" onSave={(n) => rename.mutate(n)} onDone={() => setEditing(false)} />
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="pressable group -mr-2 inline-flex min-w-0 items-center gap-2 rounded-md px-2 py-1 hover:bg-surface-2" title="Rename">
          <span className="truncate">{shown}</span>
          <Pencil className="size-3.5 shrink-0 text-subtle group-hover:text-muted" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Rename</span>
        </button>
      )}
    </div>
  );
}
