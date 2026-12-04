import type { ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "./IconButton";

export function SheetHeader({ titleId, title, description, onClose }: { titleId: string; title: string; description?: ReactNode; onClose: () => void }) {
  return (
    <header className="flex min-h-14 shrink-0 items-start gap-2 pt-2 pr-2 pl-5">
      <div className="min-w-0 flex-1 py-2">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        {description ? <div className="mt-0.5 text-sm text-muted">{description}</div> : null}
      </div>
      <IconButton label="Close" onClick={onClose}>
        <X className="size-5 pointer-fine:size-4" aria-hidden="true" />
      </IconButton>
    </header>
  );
}
