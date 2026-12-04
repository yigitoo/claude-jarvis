import { Link } from "wouter";
import { useActions } from "../hooks/useActions";
import { useTriggerAction } from "../hooks/useTriggerAction";
import { SectionLabel } from "../../../shared/ui/SectionLabel";

const QUICK_COUNT = 6;

/** One-tap computer actions under the composer. Hidden when none are defined. */
export function QuickActions() {
  const { data } = useActions();
  const { trigger, run } = useTriggerAction();
  if (!data?.length) return null;
  return (
    <section aria-labelledby="quick-actions" className="flex flex-col gap-1">
      <SectionLabel
        id="quick-actions"
        action={
          <Link href="/actions" className="inline-flex h-8 items-center text-xs font-medium text-muted hover:text-fg">
            All
          </Link>
        }
      >
        Actions
      </SectionLabel>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {data.slice(0, QUICK_COUNT).map((a) => (
          <li key={a.id} className="shrink-0">
            <button
              type="button"
              onClick={() => trigger(a, "tap")}
              disabled={run.isPending && run.variables?.action.id === a.id}
              className="pressable h-11 rounded-md border border-line bg-surface px-3 text-sm font-medium whitespace-nowrap hover:bg-surface-2 disabled:opacity-60 pointer-fine:h-8"
            >
              {a.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
