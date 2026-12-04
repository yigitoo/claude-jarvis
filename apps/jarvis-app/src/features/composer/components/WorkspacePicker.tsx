import { Folder } from "lucide-react";
import type { Workspace } from "@superskill/protocol";
import { SelectPill } from "../../../shared/ui/SelectPill";

export function WorkspacePicker({ workspaces, value, onChange }: { workspaces: Workspace[]; value: string | null; onChange: (id: string) => void }) {
  return (
    <SelectPill
      label="Workspace"
      value={value ?? ""}
      options={workspaces.map((w) => ({ value: w.id, label: w.name }))}
      onChange={onChange}
      icon={<Folder className="size-4 shrink-0 text-muted" strokeWidth={1.75} />}
      className="-ml-2"
    />
  );
}
