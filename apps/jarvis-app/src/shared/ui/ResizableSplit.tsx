import type { ReactNode } from "react";
import { useSplitRatio } from "../hooks/useSplitRatio";

const PERCENT = 100;

/** Two panes with a draggable, keyboard-operable divider (desktop only). */
export function ResizableSplit({ start, end, storageKey, label }: { start: ReactNode; end: ReactNode; storageKey: string; label: string }) {
  const { ratio, container, handle, min, max } = useSplitRatio(storageKey);
  return (
    <div ref={container} className="flex h-full min-h-0 w-full">
      <div className="min-h-0 min-w-0" style={{ flexBasis: `${ratio * PERCENT}%` }}>
        {start}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={min * PERCENT}
        aria-valuemax={max * PERCENT}
        aria-valuenow={Math.round(ratio * PERCENT)}
        tabIndex={0}
        {...handle}
        className="group relative w-px shrink-0 cursor-col-resize touch-none bg-line outline-none"
      >
        <span aria-hidden="true" className="absolute inset-y-0 -right-1.5 -left-1.5" />
        <span aria-hidden="true" className="absolute inset-y-0 -left-px w-[3px] bg-line-strong opacity-0 transition-opacity group-hover:opacity-60 group-focus-visible:opacity-100" />
      </div>
      <div className="min-h-0 min-w-0 flex-1">{end}</div>
    </div>
  );
}
