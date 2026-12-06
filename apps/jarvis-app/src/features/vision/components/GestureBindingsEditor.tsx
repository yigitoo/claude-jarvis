import { APP_ACTION_IDS, GestureSchema, type Action, type Gesture, type GestureBinding } from "@superskill/protocol";
import { SelectPill } from "../../../shared/ui/SelectPill";
import { gestureLabel } from "../gestureLabels";
import { appActions } from "../appActions";

const UNBOUND = "";
const HOLD_OPTIONS = [
  { value: "400", label: "Short hold" },
  { value: "600", label: "Hold" },
  { value: "1000", label: "Long hold" },
];
const DEFAULT_HOLD_MS = 600;

/** gesture -> action: a built-in Jarvis command or an action defined on the computer. Saves on change. */
export function GestureBindingsEditor({ bindings, actions, onChange }: { bindings: GestureBinding[]; actions: Action[]; onChange: (b: GestureBinding[]) => void }) {
  const actionOptions = [
    { value: UNBOUND, label: "Nothing" },
    ...APP_ACTION_IDS.map((id) => ({ value: id, label: appActions[id].label, group: "In Jarvis" })),
    ...actions.map((a) => ({ value: a.id, label: a.name, group: "On the computer" })),
  ];

  const update = (gesture: Gesture, patch: Partial<GestureBinding> | null) => {
    const others = bindings.filter((b) => b.gesture !== gesture);
    if (!patch) return onChange(others);
    const current = bindings.find((b) => b.gesture === gesture);
    const actionId = patch.actionId ?? current?.actionId;
    if (!actionId) return onChange(others);
    onChange([...others, { gesture, actionId, holdMs: patch.holdMs ?? current?.holdMs ?? DEFAULT_HOLD_MS }]);
  };

  return (
    <ul className="divide-y divide-line rounded-lg bg-surface px-1 shadow-card">
      {GestureSchema.options.map((g) => {
        const b = bindings.find((x) => x.gesture === g);
        return (
          <li key={g} className="flex min-h-14 flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5">
            <span className="w-28 shrink-0 text-sm font-medium">{gestureLabel[g]}</span>
            <SelectPill
              label={`Action for ${gestureLabel[g]}`}
              value={b?.actionId ?? UNBOUND}
              options={actionOptions}
              onChange={(v) => update(g, v === UNBOUND ? null : { actionId: v })}
              className={b ? "" : "text-muted"}
            />
            {b ? (
              <SelectPill
                label={`Hold time for ${gestureLabel[g]}`}
                value={String(b.holdMs)}
                options={HOLD_OPTIONS}
                onChange={(v) => update(g, { holdMs: Number(v) })}
                className="ml-auto text-muted"
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
