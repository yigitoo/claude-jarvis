import { TaskModeSchema, type TaskMode, type Workspace } from "@superskill/protocol";
import { ChoiceList, type Choice } from "../../../shared/ui/ChoiceList";
import { Sheet } from "../../../shared/ui/Sheet";
import { updateSettings } from "../../settings/store";
import { modeHint, modeLabel } from "../../tasks/labels";

export type ContextPart = "where" | "folder" | "mode";

const modeChoices: Choice<TaskMode>[] = TaskModeSchema.options.map((m) => ({ value: m, label: modeLabel[m], hint: modeHint[m] }));

/**
 * Where the next task runs. Only "this computer" runs tasks today; GitHub and VPS are shown so
 * the choice is visible, and marked as not available rather than pretending to work.
 */
type Where = "local" | "github" | "vps";
const whereChoices = (computer: string): Choice<Where>[] => [
  { value: "local", label: "Local", hint: `This computer (${computer}), in a folder you allowed` },
  { value: "github", label: "GitHub", hint: "A repository in the cloud. Not available yet", disabled: true },
  { value: "vps", label: "VPS", hint: "Your own server over SSH. Not available yet", disabled: true },
];

const titles: Record<ContextPart, { title: string; description: string }> = {
  where: { title: "Environment", description: "Where the agent runs the next task." },
  folder: { title: "Folder", description: "Folders on this computer you allowed with jarvis workspace add." },
  mode: { title: "Mode", description: "How far the agent may go without asking." },
};

/** One picker per chip: environment, folder or mode. The agent is chosen in Settings. */
export function ContextSheet({ part, onClose, workspaces, workspaceId, mode, computer }: {
  part: ContextPart | null;
  onClose: () => void;
  workspaces: Workspace[];
  workspaceId: string;
  mode: TaskMode;
  computer: string;
}) {
  const shown = part ?? "folder";
  const pick = <T,>(apply: (v: T) => void) => (v: T) => {
    apply(v);
    onClose();
  };
  return (
    <Sheet open={part !== null} onClose={onClose} title={titles[shown].title} description={titles[shown].description}>
      <div className="px-3 pt-1 pb-5">
        {shown === "where" ? <ChoiceList label="Environment" value="local" choices={whereChoices(computer)} onChange={pick<Where>(() => {})} /> : null}
        {shown === "folder" ? (
          <ChoiceList label="Folder" value={workspaceId} choices={workspaces.map((w) => ({ value: w.id, label: w.name, hint: w.path }))} onChange={pick<string>((id) => updateSettings({ workspaceId: id }))} />
        ) : null}
        {shown === "mode" ? <ChoiceList label="Mode" value={mode} choices={modeChoices} onChange={pick<TaskMode>((m) => updateSettings({ mode: m }))} /> : null}
      </div>
    </Sheet>
  );
}
