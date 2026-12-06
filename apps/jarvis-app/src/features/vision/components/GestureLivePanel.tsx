import { isAppActionId } from "@superskill/protocol";
import { appActions } from "../appActions";
import { gestureLabel } from "../gestureLabels";
import { GestureSchema } from "@superskill/protocol";
import type { Action } from "@superskill/protocol";
import type { GestureView } from "../hooks/useGestureControl";
import { HoldRing } from "./HoldRing";

const label = (g: string | null) => {
  const parsed = GestureSchema.safeParse(g);
  return parsed.success ? gestureLabel[parsed.data] : "No gesture";
};

/** What the recognizer sees right now, and how close a bound pose is to firing. */
export function GestureLivePanel({ view, actions }: { view: GestureView; actions: Action[] }) {
  const id = view.binding?.actionId;
  const action = id ? (isAppActionId(id) ? { name: appActions[id].label } : actions.find((a) => a.id === id)) : undefined;
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <HoldRing progress={view.progress} label={action ? `Holding for ${action.name}` : "Hold progress"} />
      <div className="min-w-0">
        <p className="text-sm font-medium">{label(view.gesture)}</p>
        <p className="truncate text-xs text-muted">{action ? `Hold to run "${action.name}"` : view.gesture ? "Not bound to an action" : "Show your hand to the camera"}</p>
      </div>
    </div>
  );
}
