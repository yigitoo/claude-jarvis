import { cx } from "../../../shared/lib/cx";
import { credentials } from "../../../shared/auth/credentials";
import { useStreamStatus } from "../../live/StreamStatusContext";
import type { StreamStatus } from "../../live/stream";
import { useHealth } from "../hooks/useComputer";

/** Connected is the quiet normal state (a neutral dot); only trouble gets a colour. */
const statusView: Record<StreamStatus, { text: string; dot: string }> = {
  live: { text: "Connected", dot: "bg-muted" },
  connecting: { text: "Connecting", dot: "bg-ochre" },
  reconnecting: { text: "Reconnecting", dot: "bg-ochre" },
  idle: { text: "Offline", dot: "bg-subtle" },
  unauthorized: { text: "Signed out", dot: "bg-danger" },
};

export function useDeviceName(): string {
  const health = useHealth();
  return health.data?.name ?? credentials.get()?.computerName ?? "Computer";
}

/** The computer's live connection state as a dot and a word (`dotOnly`: the word is for screen readers). */
export function DeviceStatus({ className, dotOnly }: { className?: string; dotOnly?: boolean }) {
  const view = statusView[useStreamStatus()];
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs text-muted", className)} title={view.text}>
      <span aria-hidden="true" className={cx("size-1.5 rounded-full", view.dot)} />
      <span role="status" className={dotOnly ? "sr-only" : undefined}>
        {view.text}
      </span>
    </span>
  );
}
