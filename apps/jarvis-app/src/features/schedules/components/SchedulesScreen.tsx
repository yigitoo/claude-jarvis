import { useState } from "react";
import { CalendarClock, Ellipsis, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { Link } from "wouter";
import type { Schedule } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Menu } from "../../../shared/ui/Menu";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { useSchedules, useScheduleMutations } from "../hooks/useSchedules";
import { SCHEDULE_PRESETS } from "../presets";
import type { SchedulePreset } from "./ScheduleSheet";
import { nextText, whenText } from "../labels";
import { ScheduleSheet } from "./ScheduleSheet";
import { SwitchControl } from "../../../shared/ui/Switch";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";


function ScheduleCard({ s, now, onEdit }: { s: Schedule; now: number; onEdit: () => void }) {
  const { patch, remove, run } = useScheduleMutations();
  const ws = useWorkspaces().data?.find((w) => w.id === s.workspaceId)?.name ?? s.workspaceId;
  return (
    <li className={cx("rounded-lg bg-surface p-4 ring-1 ring-line transition-opacity", !s.enabled && "opacity-70")}>
      <div className="flex items-start gap-3">
        <span className={cx("mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-md", s.enabled ? "bg-signal/15 text-signal-text" : "bg-surface-2 text-subtle")}>
          <CalendarClock className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold">{s.title}</h3>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {whenText(s)} · {ws}
          </p>
          <p className="mt-2 line-clamp-2 text-sm text-fg/80">{s.prompt}</p>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-subtle tabular-nums">
            <span className={s.enabled ? "text-muted" : ""}>{nextText(s.nextRunAt, now)}</span>
            {s.lastTaskId ? (
              <Link href={`/t/${s.lastTaskId}`} className="underline-offset-2 hover:text-fg hover:underline">
                Last run
              </Link>
            ) : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <SwitchControl checked={s.enabled} label={s.enabled ? `Pause ${s.title}` : `Resume ${s.title}`} onChange={(enabled) => patch.mutate({ id: s.id, patch: { enabled } })} />
          <Menu
            label={`More for ${s.title}`}
            placement="down"
            items={[
              { label: "Run now", icon: Play, disabled: run.isPending, onSelect: () => run.mutate(s.id) },
              { label: "Edit", icon: Pencil, onSelect: onEdit },
              { label: "Delete", icon: Trash2, tone: "danger", onSelect: () => deleteAfterConfirm({ title: `Delete "${s.title}"?`, description: "It stops running. Chats it already started stay." }, () => remove.mutate(s.id)) },
            ]}
            trigger={<Ellipsis className="size-4.5" strokeWidth={2} aria-hidden="true" />}
            triggerClassName="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8"
          />
        </div>
      </div>
    </li>
  );
}

/** Tasks that start themselves: what, where and when, with pause, run now and edit. */
export function SchedulesScreen() {
  const schedules = useSchedules();
  const now = useNow(30_000);
  const [sheet, setSheet] = useState<{ editing: Schedule | null; preset?: SchedulePreset } | null>(null);
  const items = schedules.data ?? [];
  const add = () => setSheet({ editing: null });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader
        title="Scheduled"
        backHref={null}
        actions={
          <Button size="sm" variant="primary" onClick={add}>
            <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
            New schedule
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="page-x w-full pt-4 pb-8">
          <p className="max-w-prose pb-4 text-sm text-muted">Jarvis starts these on this computer at the time you set, the same as a task you send. Risky steps still wait for your approval.</p>
          {schedules.isError ? (
            <Notice tone="danger" title="Couldn't load schedules" action={<Button size="sm" onClick={() => void schedules.refetch()}>Try again</Button>}>
              {schedules.error.message}
            </Notice>
          ) : null}
          {schedules.isPending ? (
            <div className="flex flex-col gap-3">
              {[0, 1].map((i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
          ) : null}
          {schedules.isSuccess && items.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Nothing scheduled"
              action={
                <Button variant="primary" onClick={add}>
                  <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                  Schedule a task
                </Button>
              }
            >
              Run the tests every morning, check dependencies on Mondays, or write a daily summary.
            </EmptyState>
          ) : null}
          {schedules.isSuccess && items.length === 0 ? (
            <section aria-label="Ready-made schedules" className="mx-auto mt-2 flex w-full max-w-md flex-col">
              <h3 className="micro-label px-3 pb-1 text-subtle">Or start from one</h3>
              {SCHEDULE_PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => setSheet({ editing: null, preset: p })}
                  className="pressable flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left hover:bg-surface-2 pointer-fine:min-h-11"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] text-fg">{p.title}</span>
                    <span className="block truncate text-xs text-muted">{p.when}</span>
                  </span>
                  <Plus className="size-4 shrink-0 text-subtle" strokeWidth={2} aria-hidden="true" />
                </button>
              ))}
            </section>
          ) : null}
          <ul className="flex flex-col gap-3">
            {items.map((s) => (
              <ScheduleCard key={s.id} s={s} now={now} onEdit={() => setSheet({ editing: s })} />
            ))}
          </ul>
        </div>
      </div>
      {sheet ? <ScheduleSheet key={sheet.editing?.id ?? sheet.preset?.title ?? "new"} open onClose={() => setSheet(null)} editing={sheet.editing} preset={sheet.preset} /> : null}
    </div>
  );
}
