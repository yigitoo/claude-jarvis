import { createContext, useContext, type ReactNode } from "react";
import { SectionHeader } from "../../../shared/ui/SectionHeader";

/** Inside the settings dialog the pane already says which section this is: the group's own title hides. */
export const SettingsPaneTitle = createContext<string | null>(null);

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = `settings-${title.toLowerCase().replace(/\W+/g, "-")}`;
  const pane = useContext(SettingsPaneTitle);
  return (
    <section aria-labelledby={pane ? undefined : id} aria-label={pane ? title : undefined} className="flex flex-col gap-1">
      {pane ? null : (
        <SectionHeader id={id} className="px-4">
          {title}
        </SectionHeader>
      )}
      <div className="divide-y divide-line rounded-lg bg-surface px-4 shadow-card">{children}</div>
    </section>
  );
}

export function SettingsRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm">
      <span className="text-muted">{label}</span>
      <span className="min-w-0 truncate text-right">{children}</span>
    </div>
  );
}
