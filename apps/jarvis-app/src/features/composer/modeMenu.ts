import type { TaskMode } from "@superskill/protocol";
import type { MenuItem } from "../../shared/ui/Menu";
import { updateSettings } from "../settings/store";
import { modeIcon, modeLabel } from "../tasks/labels";

const MODES: TaskMode[] = ["ask", "plan", "build", "full"];

/** The four modes for "+", the current one marked: every composer offers them, phone included. */
export function modeMenuItems(current: TaskMode): MenuItem[] {
  return MODES.map((m) => ({
    label: `${modeLabel[m]} mode`,
    icon: modeIcon[m],
    hint: m === current ? "On" : undefined,
    onSelect: () => updateSettings({ mode: m }),
  }));
}
