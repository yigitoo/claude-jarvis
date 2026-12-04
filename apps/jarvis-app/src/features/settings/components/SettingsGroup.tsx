import type { ReactNode } from "react";
import { SectionHeader } from "../../../shared/ui/SectionHeader";

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = `settings-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <SectionHeader id={id} className="px-4">
        {title}
      </SectionHeader>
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
