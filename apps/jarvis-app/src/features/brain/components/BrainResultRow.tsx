import { Link } from "wouter";
import { Pin } from "lucide-react";
import type { BrainPage } from "@superskill/protocol";
import { shortAgo } from "../../../shared/lib/format";
import { brainHref } from "../hooks/useBrain";

export function BrainResultRow({ page, now }: { page: BrainPage; now: number }) {
  return (
    <Link href={brainHref(page.slug)} className="pressable -mx-3 flex flex-col gap-1 rounded-md px-3 py-3.5 hover:bg-surface-2">
      <span className="flex items-baseline gap-2">
        {page.pinned ? <Pin className="size-3.5 shrink-0 self-center text-signal" strokeWidth={2} aria-label="Kept for good" /> : null}
        <span className="min-w-0 flex-1 truncate text-base font-medium">{page.title}</span>
        <time dateTime={page.updatedAt} className="shrink-0 font-mono text-xs text-subtle tabular-nums">
          {shortAgo(page.updatedAt, now)}
        </time>
      </span>
      <span className="flex items-center gap-1.5 text-xs text-muted">
        {page.type ? <span>{page.type}</span> : null}
        {page.type ? <span aria-hidden="true">·</span> : null}
        <span className="truncate font-mono">{page.slug}</span>
      </span>
      {page.excerpt ? <span className="line-clamp-2 text-sm text-muted">{page.excerpt}</span> : null}
    </Link>
  );
}
