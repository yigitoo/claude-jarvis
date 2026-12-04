import { useEffect } from "react";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { updateSettings, useSettings } from "../../settings/store";

/** The selected workspace, falling back to the first allowed one if the saved id vanished. */
export function useWorkspaceSelection() {
  const workspaces = useWorkspaces();
  const { workspaceId } = useSettings();
  const list = workspaces.data ?? [];
  const selected = list.find((w) => w.id === workspaceId) ?? list[0] ?? null;

  useEffect(() => {
    if (selected && selected.id !== workspaceId) updateSettings({ workspaceId: selected.id });
  }, [selected, workspaceId]);

  return { workspaces, list, selected, select: (id: string) => updateSettings({ workspaceId: id }) };
}
