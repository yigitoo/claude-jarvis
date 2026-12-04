import type { ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "./IconButton";

export function SheetHeader({ titleId, title, description, onClose }: { titleId: string; title: string; description?: ReactNode; onClose: () => void }) {
  return (
    <header className="flex min-h-14 items-center gap-2 border-b border-line pr-2 pl-5">
      <div className="min-w-0 flex-1 py-2">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {description ? <div className="text-sm text-muted">{description}</div> : null}
      </div>
      <IconButton label="Close" onClick={onClose}>
        <X className="size-5 pointer-fine:size-4" aria-hidden="true" />
      </IconButton>
    </header>
  );
}
