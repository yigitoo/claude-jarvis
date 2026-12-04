import { ChevronRight } from "lucide-react";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { useActions } from "../../actions/hooks/useActions";
import { useTriggerAction } from "../../actions/hooks/useTriggerAction";
import { ActionRow } from "../../actions/components/ActionRow";
import { openPalette } from "../../palette/paletteStore";

const SUGGESTED = 3;

/** A few one-tap commands as plain rows, and the way into all of them ("/"). */
export function Suggestions() {
  const { data } = useActions();
  const { trigger, run } = useTriggerAction();
  if (!data?.length) return null;
  return (
    <section aria-labelledby="suggested" className="flex flex-col">
      <SectionHeader id="suggested" className="px-3">
        Quick actions
      </SectionHeader>
      <ul className="flex flex-col">
        {data.slice(0, SUGGESTED).map((a) => (
          <li key={a.id}>
            <ActionRow action={a} busy={run.isPending && run.variables?.action.id === a.id} onRun={() => trigger(a, "tap")} />
          </li>
        ))}
        <li>
          <button type="button" onClick={openPalette} className="pressable flex min-h-12 w-full items-center gap-3.5 rounded-md px-3 text-left text-muted hover:bg-surface-2 hover:text-fg pointer-fine:min-h-11">
            <kbd className="inline-flex size-4.5 shrink-0 items-center justify-center font-mono text-sm">/</kbd>
            <span className="flex-1 text-base">All commands</span>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </section>
  );
}
