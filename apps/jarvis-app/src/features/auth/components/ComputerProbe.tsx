import type { UseQueryResult } from "@tanstack/react-query";
import type { Health } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";

/** One line: can this device see the computer at all (before any token exists)? */
export function ComputerProbe({ health }: { health: UseQueryResult<Health> }) {
  return (
    <div className="flex h-11 items-center gap-2 border-y border-line text-sm" aria-live="polite">
      <span aria-hidden="true" className={cx("size-2 rounded-full", health.isSuccess ? "bg-muted" : health.isError ? "bg-danger" : "bg-subtle")} />
      {health.isSuccess ? (
        <span>
          <span className="text-muted">Computer</span> <span className="font-medium">{health.data.name}</span>
        </span>
      ) : (
        <span className="text-muted">{health.isError ? "Computer not reachable from here" : "Looking for your computer…"}</span>
      )}
      {health.isError ? (
        <button type="button" onClick={() => void health.refetch()} className="ml-auto h-11 px-1 text-sm font-medium text-signal-text">
          Try again
        </button>
      ) : null}
    </div>
  );
}
