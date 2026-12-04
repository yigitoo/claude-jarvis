import { Link } from "wouter";
import { cx } from "../shared/lib/cx";
import { DotMark } from "../shared/ui/DotMark";
import { credentials } from "../shared/auth/credentials";
import { useHealth } from "../features/computer/hooks/useComputer";
import { useStreamStatus } from "../features/live/StreamStatusContext";
import type { StreamStatus } from "../features/live/stream";

const statusView: Record<StreamStatus, { text: string; dot: string }> = {
  live: { text: "Live", dot: "bg-muted" },
  connecting: { text: "Connecting", dot: "bg-signal" },
  reconnecting: { text: "Reconnecting", dot: "bg-signal" },
  idle: { text: "Offline", dot: "bg-subtle" },
  unauthorized: { text: "Signed out", dot: "bg-danger" },
};

/** Mark + computer name + live connection state. */
export function ConnectionLabel() {
  const status = useStreamStatus();
  const health = useHealth();
  const name = health.data?.name ?? credentials.get()?.computerName ?? "Computer";
  const view = statusView[status];
  return (
    <Link href="/settings" className="flex min-w-0 items-center gap-2.5 rounded-md py-1 pr-2">
      <DotMark className="size-7 shrink-0" />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-sm font-semibold">{name}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden="true" className={cx("size-1.5 rounded-full", view.dot)} />
          <span role="status">{view.text}</span>
        </span>
      </span>
    </Link>
  );
}
