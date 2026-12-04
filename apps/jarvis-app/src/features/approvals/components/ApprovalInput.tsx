import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Approval } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";

/** The raw (already redacted) tool input, collapsed by default. */
export function ApprovalInput({ input }: { input: Approval["input"] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="mt-1 -ml-1 inline-flex min-h-9 items-center gap-1 rounded-sm px-1 text-sm text-muted hover:text-fg"
      >
        <ChevronRight className={cx("size-3.5 transition-transform duration-150", open && "rotate-90")} aria-hidden="true" />
        Input
      </button>
      <pre
        id={id}
        hidden={!open}
        className="mt-1 max-h-56 overflow-auto rounded-md border border-line bg-surface-2 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap"
      >
        {JSON.stringify(input, null, 2)}
      </pre>
    </>
  );
}
