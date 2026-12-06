import { useRef, useState } from "react";
import { ListFilter } from "lucide-react";
import { cx } from "../../../shared/lib/cx";
import { Popover } from "../../../shared/ui/Popover";
import { Segmented, type SegmentedOption } from "../../../shared/ui/Segmented";
import { DEFAULT_RECENTS_VIEW, isDefaultView, recentsView, setRecentsView, type RecentsView } from "../recentsView";

const ROWS: { [K in keyof RecentsView]: { label: string; options: SegmentedOption<RecentsView[K]>[] } } = {
  project: { label: "Project", options: [{ value: "all", label: "All" }, { value: "current", label: "This one" }] },
  since: { label: "Last activity", options: [{ value: "all", label: "Any" }, { value: "day", label: "Today" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }] },
  groupBy: { label: "Group by", options: [{ value: "none", label: "None" }, { value: "project", label: "Project" }, { value: "date", label: "Date" }] },
  sortBy: { label: "Sort by", options: [{ value: "activity", label: "Last activity" }, { value: "created", label: "Created" }] },
};

/** The filter button beside "Recents": which chats show, and how they are grouped and sorted. */
export function RecentsFilter() {
  const view = recentsView.use();
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const changed = !isDefaultView(view);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-label="Filter chats"
        title="Filter chats"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cx("pressable relative inline-flex size-9 shrink-0 items-center justify-center rounded-md text-subtle hover:bg-surface-2 hover:text-fg pointer-fine:size-7", open && "bg-surface-2 text-fg")}
      >
        <ListFilter className="size-3.5" strokeWidth={2} aria-hidden="true" />
        {changed ? <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-signal" /> : null}
      </button>
      <Popover anchor={anchor.current} open={open} onClose={() => setOpen(false)} label="Filter chats" side="right" className="w-80 p-3">
        <div className="flex flex-col gap-3">
          {(Object.keys(ROWS) as Array<keyof RecentsView>).map((k) => (
            <div key={k} className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">{ROWS[k].label}</span>
              <Segmented label={ROWS[k].label} value={view[k]} options={ROWS[k].options as SegmentedOption<string>[]} onChange={(v) => setRecentsView({ [k]: v } as Partial<RecentsView>)} />
            </div>
          ))}
          {changed ? (
            <button type="button" onClick={() => setRecentsView(DEFAULT_RECENTS_VIEW)} className="self-start text-xs text-muted underline underline-offset-2 hover:text-fg">
              Reset
            </button>
          ) : null}
        </div>
      </Popover>
    </>
  );
}
