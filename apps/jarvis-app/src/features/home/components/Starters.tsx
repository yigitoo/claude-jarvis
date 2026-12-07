import { ChevronRight, GitCompare, ListChecks, Newspaper, Sparkles, type LucideIcon } from "lucide-react";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { fillComposer } from "../../composer/fillStore";
import { HOME_DRAFT_KEY } from "./HomeComposer";

interface Starter {
  icon: LucideIcon;
  label: string;
  prompt: string;
}

/** Ways in for a quiet home: each puts a ready prompt in the field to edit or send. */
export const STARTERS: readonly Starter[] = [
  { icon: Newspaper, label: "Brief me on this project", prompt: "Brief me on this project: what changed in the last day (commits, open branches, uncommitted work) and what looks like the next thing to do." },
  { icon: GitCompare, label: "Review my uncommitted changes", prompt: "Review my uncommitted changes: real bugs first, then anything risky. Don't change files." },
  { icon: ListChecks, label: "Find what's unfinished", prompt: "Find unfinished work in this project (TODOs, failing tests, half-done features) and list the top five by impact." },
  { icon: Sparkles, label: "Suggest an improvement", prompt: "Suggest one improvement to this project that would matter most to its users, with a short plan. Don't change files yet." },
];

export function Starters() {
  // Each starter fills the composer, which needs a project: with none, Home shows NoProjects instead.
  const workspaces = useWorkspaces();
  if (!workspaces.data?.length) return null;
  return (
    <section aria-labelledby="starters" className="flex flex-col">
      <SectionHeader id="starters" className="px-3">
        Start with
      </SectionHeader>
      <ul className="flex flex-col">
        {STARTERS.map((s) => (
          <li key={s.label}>
            <button
              type="button"
              onClick={() => fillComposer(HOME_DRAFT_KEY, s.prompt)}
              className="pressable group flex min-h-12 w-full items-center gap-3.5 rounded-md px-3 text-left text-fg/90 hover:bg-surface-2 hover:text-fg pointer-fine:min-h-11"
            >
              <s.icon className="size-4.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
              <span className="flex-1 text-base">{s.label}</span>
              <ChevronRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
