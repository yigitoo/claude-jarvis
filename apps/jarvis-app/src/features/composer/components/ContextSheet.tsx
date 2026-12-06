import { TaskModeSchema, type TaskMode, type Workspace } from "@superskill/protocol";
import { ChoiceList, type Choice } from "../../../shared/ui/ChoiceList";
import { Sheet } from "../../../shared/ui/Sheet";
import { Popover, PopoverChoices } from "../../../shared/ui/Popover";
import { updateSettings } from "../../settings/store";
import { modeHint, modeIcon, modeLabel, modeTone } from "../../tasks/labels";
import { FolderPlus, Github } from "lucide-react";
import { locationHint, whereIcon, whereOf, type Where } from "../../environments/environments";

/** Below the project list: start a new project or bring in a repository, where this one lives. */
export type ProjectAction = "new" | "clone";

function ProjectActions({ onAction, host }: { onAction: (a: ProjectAction) => void; host: string | undefined }) {
  const where = host ? ` on ${host.replace(/^[^@]*@/, "")}` : "";
  const row = "pressable flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-fg outline-none hover:bg-surface-2 focus-visible:bg-surface-2";
  return (
    <div className="mt-1 flex flex-col border-t border-line pt-1">
      <button type="button" className={row} onClick={() => onAction("new")}>
        <FolderPlus className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
        New project{where}
      </button>
      <button type="button" className={row} onClick={() => onAction("clone")}>
        <Github className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
        Clone from GitHub{where}
      </button>
    </div>
  );
}

export type ContextPart = "where" | "folder" | "mode";

const modeChoices: Choice<TaskMode>[] = TaskModeSchema.options.map((m) => ({ value: m, label: modeLabel[m], hint: modeHint[m], labelClassName: modeTone[m], icon: modeIcon[m] }));

/** Where the next task runs: a folder here, a GitHub repository cloned here, or a server over SSH. */
const whereChoices = (computer: string): Choice<Where>[] => [
  { value: "local", label: "Local", hint: `This computer (${computer}), in a folder you allowed`, icon: whereIcon.local },
  { value: "github", label: "GitHub", hint: "One of your repositories, cloned on this computer", icon: whereIcon.github },
  { value: "vps", label: "VPS", hint: "Your own server over SSH", icon: whereIcon.vps },
];

const titles: Record<ContextPart, { title: string; description: string }> = {
  where: { title: "Environment", description: "Where the agent runs the next task." },
  folder: { title: "Project", description: "Where in this environment the next task works." },
  mode: { title: "Mode", description: "How far the agent may go without asking." },
};

/** One picker per chip: environment, folder or mode. The agent is chosen in Settings. */
export function ContextSheet({ part, onClose, workspaces, workspaceId, mode, computer, onWhere, onAction }: {
  part: ContextPart | null;
  onClose: () => void;
  workspaces: Workspace[];
  workspaceId: string;
  mode: TaskMode;
  computer: string;
  onWhere: (w: Where) => void;
  onAction?: (a: ProjectAction) => void;
}) {
  const shown = part ?? "folder";
  const current = workspaces.find((w) => w.id === workspaceId);
  const where = whereOf(current);
  const here = workspaces.filter((w) => whereOf(w) === where);
  const pick = <T,>(apply: (v: T) => void) => (v: T) => {
    apply(v);
    onClose();
  };
  return (
    <Sheet open={part !== null} onClose={onClose} title={titles[shown].title} description={titles[shown].description}>
      <div className="px-3 pt-1 pb-5">
        {shown === "where" ? <ChoiceList label="Environment" value={where} choices={whereChoices(computer)} onChange={pick<Where>(onWhere)} /> : null}
        {shown === "folder" ? (
          <>
            <ChoiceList label="Project" value={workspaceId} choices={here.map((w) => ({ value: w.id, label: w.name, hint: locationHint(w) }))} onChange={pick<string>((id) => updateSettings({ workspaceId: id }))} />
            {onAction ? <ProjectActions host={current?.host} onAction={pick<ProjectAction>(onAction)} /> : null}
          </>
        ) : null}
        {shown === "mode" ? <ChoiceList label="Mode" value={mode} choices={modeChoices} onChange={pick<TaskMode>((m) => updateSettings({ mode: m }))} /> : null}
      </div>
    </Sheet>
  );
}

/** Desktop: the same three pickers as a compact dropdown anchored to the chip. */
export function ContextPopover({ part, anchor, onClose, workspaces, workspaceId, mode, computer, onWhere, onAction }: {
  part: ContextPart | null;
  anchor: HTMLElement | null;
  onClose: () => void;
  workspaces: Workspace[];
  workspaceId: string;
  mode: TaskMode;
  computer: string;
  onWhere: (w: Where) => void;
  onAction?: (a: ProjectAction) => void;
}) {
  const pick = <T,>(apply: (v: T) => void) => (v: T) => {
    apply(v);
    onClose();
  };
  const shown = part ?? "folder";
  const current = workspaces.find((w) => w.id === workspaceId);
  const where = whereOf(current);
  const here = workspaces.filter((w) => whereOf(w) === where);
  return (
    <Popover anchor={anchor} open={part !== null} onClose={onClose} label={titles[shown].title} className={shown === "folder" ? "min-w-64" : "min-w-60"}>
      {shown === "where" ? <PopoverChoices value={where} options={whereChoices(computer)} onPick={pick<Where>(onWhere)} /> : null}
      {shown === "folder" ? (
        <>
          <div className="max-h-80 overflow-y-auto">
            <PopoverChoices value={workspaceId} options={here.map((w) => ({ value: w.id, label: w.name, hint: locationHint(w) }))} onPick={pick<string>((id) => updateSettings({ workspaceId: id }))} />
          </div>
          {onAction ? <ProjectActions host={current?.host} onAction={pick<ProjectAction>(onAction)} /> : null}
        </>
      ) : null}
      {shown === "mode" ? <PopoverChoices value={mode} options={modeChoices} onPick={pick<TaskMode>((m) => updateSettings({ mode: m }))} /> : null}
    </Popover>
  );
}
