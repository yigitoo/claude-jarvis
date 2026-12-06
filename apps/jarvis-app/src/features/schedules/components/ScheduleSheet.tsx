import { useState, type FormEvent } from "react";
import type { Schedule, ScheduleRepeat, TaskMode } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { Segmented } from "../../../shared/ui/Segmented";
import { Sheet } from "../../../shared/ui/Sheet";
import { TimePicker } from "../../../shared/ui/TimePicker";
import { useWorkspaceSelection } from "../../tasks/hooks/useWorkspaceSelection";
import { modeLabel } from "../../tasks/labels";
import { useScheduleMutations } from "../hooks/useSchedules";
import { repeatLabel, WEEKDAYS } from "../labels";
import { field, Field } from "../../../shared/ui/fields";



/** New schedule or edit one: what to ask, where, and when it repeats. */
export type SchedulePreset = Pick<Schedule, "title" | "prompt" | "repeat" | "time" | "weekday" | "mode">;

export function ScheduleSheet({ open, onClose, editing, preset }: { open: boolean; onClose: () => void; editing: Schedule | null; preset?: SchedulePreset }) {
  const start = editing ?? preset;
  const { list, selected } = useWorkspaceSelection();
  const { create, patch } = useScheduleMutations();
  const [title, setTitle] = useState(start?.title ?? "");
  const [prompt, setPrompt] = useState(start?.prompt ?? "");
  const [workspaceId, setWorkspaceId] = useState(editing?.workspaceId ?? selected?.id ?? "");
  const [repeat, setRepeat] = useState<ScheduleRepeat>(start?.repeat ?? "daily");
  const [time, setTime] = useState(start?.time ?? "09:00");
  const [weekday, setWeekday] = useState(start?.weekday ?? 1);
  const [mode, setMode] = useState<TaskMode>(start?.mode ?? "build");
  const busy = create.isPending || patch.isPending;
  const ready = title.trim() && prompt.trim() && (workspaceId || selected) && /^\d\d:\d\d$/.test(time);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const body = { title: title.trim(), prompt: prompt.trim(), workspaceId: workspaceId || selected!.id, repeat, time, weekday, mode };
    const done = { onSuccess: onClose };
    if (editing) patch.mutate({ id: editing.id, patch: body }, done);
    else create.mutate(body, done);
  };

  return (
    <Sheet open={open} onClose={onClose} title={editing ? "Edit schedule" : "New schedule"} description="Jarvis starts it on this computer at the time you pick. Risky steps still ask you first.">
      <form onSubmit={submit} className="flex flex-col gap-4 p-4">
        <Field label="Name">
          <input data-autofocus className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Morning test run" maxLength={120} required />
        </Field>
        <Field label="What should Jarvis do?">
          <textarea className={`${field} min-h-28 resize-y leading-relaxed`} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Run the test suite and summarise anything that fails." required />
        </Field>
        <Field label="Project">
          <select className={field} value={workspaceId || selected?.id || ""} onChange={(e) => setWorkspaceId(e.target.value)}>
            {list.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted">Repeat</span>
          <Segmented label="Repeat" value={repeat} onChange={setRepeat} options={(["hourly", "daily", "weekdays", "weekly"] as const).map((v) => ({ value: v, label: repeatLabel[v].replace("Every ", "").replace(/^./, (c) => c.toUpperCase()) }))} />
        </div>
        {repeat === "weekly" ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">Day</span>
            <div role="radiogroup" aria-label="Day" className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={weekday === i}
                  aria-label={d}
                  onClick={() => setWeekday(i)}
                  className={cx(
                    "pressable rounded-md py-2 text-xs font-medium transition-colors",
                    weekday === i ? "bg-fg text-bg" : "bg-surface-2 text-muted hover:text-fg",
                  )}
                >
                  {d.slice(0, 2)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted">{repeat === "hourly" ? "Minute past the hour" : "Time"}</span>
          <TimePicker label={repeat === "hourly" ? "Minute past the hour" : "Time"} value={time} onChange={setTime} minutesOnly={repeat === "hourly"} />
          {repeat === "hourly" ? null : <span className="text-xs text-subtle">This computer's time.</span>}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted">Mode</span>
          <Segmented label="Mode" value={mode} onChange={setMode} options={(["ask", "plan", "build"] as const).map((v) => ({ value: v, label: modeLabel[v] }))} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!ready}>
            {editing ? "Save" : "Schedule"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
