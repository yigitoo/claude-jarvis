import { toast } from "../../shared/toast/toast";
import type { EventHandler } from "../live/types";

/** Our own runs already toast; surface failures from other devices or gestures too. */
export const actionsEventHandler: EventHandler = (e) => {
  if (e.type === "action.ran" && !e.ok) toast("An action failed on your computer.", "danger");
};
