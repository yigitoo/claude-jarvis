import type { TaskStatus } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { statusLabel } from "../labels";
import { StatusGlyph } from "./StatusGlyph";

export function StatusPill({ status }: { status: TaskStatus }) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-xs font-medium",
        status === "waiting_approval" ? "border-signal/40 text-fg" : "border-line text-muted",
      )}
    >
      <StatusGlyph status={status} className="size-3.5" />
      {statusLabel[status]}
    </span>
  );
}
