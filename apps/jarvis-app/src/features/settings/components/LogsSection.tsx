import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { Notice } from "../../../shared/ui/Notice";
import { Segmented } from "../../../shared/ui/Segmented";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { SettingsGroup } from "./SettingsGroup";

type Filter = "all" | "problems";
const REFRESH_MS = 5_000;
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** What the daemon printed since it started (secrets redacted), newest at the bottom, refreshed while open. */
export function LogsSection() {
  const [filter, setFilter] = useState<Filter>("all");
  const logs = useQuery({ queryKey: queryKeys.daemonLogs, queryFn: () => api.daemonLogs(500), refetchInterval: REFRESH_MS });
  const end = useRef<HTMLDivElement>(null);
  const lines = (logs.data ?? []).filter((l) => filter === "all" || l.level !== "info");
  const count = lines.length;
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [count]);

  return (
    <SettingsGroup title="Logs">
      <div className="flex items-center justify-between gap-3 py-3">
        <Segmented
          label="Show"
          value={filter}
          onChange={(v) => setFilter(v as Filter)}
          options={[
            { value: "all", label: "Everything" },
            { value: "problems", label: "Warnings and errors" },
          ]}
        />
        <Button size="sm" variant="ghost" loading={logs.isFetching} onClick={() => void logs.refetch()}>
          Refresh
        </Button>
      </div>
      {logs.isError ? (
        <Notice tone="danger" title="Couldn't read the log">{logs.error.message}</Notice>
      ) : logs.isPending ? (
        <Skeleton className="h-64 rounded-lg" />
      ) : count === 0 ? (
        <p className="py-6 text-sm text-muted">{filter === "all" ? "Nothing logged since the daemon started." : "No warnings or errors since the daemon started."}</p>
      ) : (
        <div role="log" aria-label="Daemon log" className="max-h-[60vh] overflow-auto rounded-lg bg-surface-2 p-3 font-mono text-[12px] leading-relaxed ring-1 ring-line">
          {lines.map((l, i) => (
            <div key={`${l.at}-${i}`} className="flex gap-3 whitespace-pre-wrap">
              <time dateTime={l.at} className="shrink-0 text-subtle tabular-nums">{time(l.at)}</time>
              <span className={cx("min-w-0 break-words", l.level === "error" ? "text-danger-text" : l.level === "warn" ? "text-ochre" : "text-fg")}>{l.text}</span>
            </div>
          ))}
          <div ref={end} />
        </div>
      )}
      <p className="py-3 text-xs text-subtle">Kept in memory since the daemon last started, up to 1000 lines. The full log is on the computer running Jarvis.</p>
    </SettingsGroup>
  );
}
