import type { ReactNode } from "react";

export function SectionLabel({ children, id, action }: { children: ReactNode; id?: string; action?: ReactNode }) {
  return (
    <div className="flex h-8 items-center justify-between">
      <h2 id={id} className="text-xs font-medium tracking-wide text-muted uppercase">
        {children}
      </h2>
      {action}
    </div>
  );
}
