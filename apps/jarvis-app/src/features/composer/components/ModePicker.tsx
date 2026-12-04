import { TaskModeSchema, type TaskMode } from "@superskill/protocol";
import { Segmented } from "../../../shared/ui/Segmented";
import { modeHint, modeLabel } from "../../tasks/labels";

const options = TaskModeSchema.options.map((m) => ({ value: m, label: modeLabel[m], hint: modeHint[m] }));

export function ModePicker({ value, onChange }: { value: TaskMode; onChange: (m: TaskMode) => void }) {
  return <Segmented label="Mode" value={value} options={options} onChange={onChange} className="w-full max-w-60" />;
}
