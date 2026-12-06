import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Pin, PinOff, Share2, Trash2 } from "lucide-react";
import { useShareToHub } from "../../hub/useHub";
import { Button } from "../../../shared/ui/Button";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog";
import { relative } from "../../../shared/lib/format";
import { Markdown } from "../../../shared/ui/Markdown";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { brainHref, useBrainPage, useBrainPageMutations } from "../hooks/useBrain";

export function BrainPageScreen({ slug }: { slug: string }) {
  const page = useBrainPage(slug);
  const p = page.data?.page;
  const { pin, remove } = useBrainPageMutations();
  const share = useShareToHub();
  const [, navigate] = useLocation();
  const [confirming, setConfirming] = useState(false);
  const pinned = p?.pinned ?? false;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader
        backHref="/settings/memory"
        title={p?.title ?? slug}
        subtitle={<span className="font-mono">{slug}</span>}
        actions={
          p ? (
            <div className="flex items-center gap-1">
              <Button size="sm" variant={pinned ? "secondary" : "ghost"} loading={pin.isPending} onClick={() => pin.mutate({ slug: p.slug, pinned: !pinned })} title={pinned ? "Let it go with its chat" : "Keep it even if the chat is deleted"}>
                {pinned ? <PinOff className="size-4" strokeWidth={1.75} aria-hidden="true" /> : <Pin className="size-4" strokeWidth={1.75} aria-hidden="true" />}
                {pinned ? "Kept" : "Keep for good"}
              </Button>
              <Button size="sm" variant="ghost" aria-label="Share to Hub" title="Share to Hub: everyone on this Jarvis can read this page" loading={share.isPending} onClick={() => share.mutate({ kind: "doc", slug: p.slug })}>
                <Share2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <Button size="sm" variant="ghost" aria-label="Delete page" title="Delete" onClick={() => setConfirming(true)}>
                <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          ) : null
        }
      />
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        icon={Trash2}
        tone="danger"
        title="Delete this page?"
        description="Agents won't see it again. This can't be undone."
        actions={
          <>
            <Button variant="secondary" className="ring-1 ring-line-strong ring-inset" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              className="ring-1 ring-danger/45 ring-inset"
              loading={remove.isPending}
              onClick={() =>
                remove.mutate(slug, {
                  onSuccess: () => {
                    setConfirming(false);
                    navigate("/settings/memory");
                  },
                })
              }
            >
              Delete
            </Button>
          </>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <article className="page-x w-full pt-4 pb-10 [--page-w:46rem]">
          {page.isPending ? <Skeleton className="h-48 rounded-lg" /> : null}
          {page.isError ? <Notice tone="danger" title="Couldn't open this page" action={<Button size="sm" onClick={() => void page.refetch()}>Try again</Button>}>{page.error.message}</Notice> : null}
          {p ? (
            <p className="mb-4 text-xs text-muted">
              {pinned ? <span className="text-signal-text">Kept for good · </span> : p.taskId ? "From a chat · " : ""}
              {p.type ? `${p.type} · ` : ""}updated <time dateTime={p.updatedAt}>{relative(p.updatedAt)}</time>
            </p>
          ) : null}
          {page.data ? <Markdown source={page.data.markdown} wikilinks /> : null}
          {page.data && page.data.backlinks.length > 0 ? (
            <section aria-label="Backlinks" className="mt-8 border-t border-line pt-4">
              <SectionHeader>Linked from</SectionHeader>
              <ul className="flex flex-col">
                {page.data.backlinks.map((b) => (
                  <li key={b}>
                    <Link href={brainHref(b)} className="inline-flex min-h-9 items-center font-mono text-sm text-fg underline decoration-subtle underline-offset-2 hover:decoration-fg">
                      {b}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </article>
      </div>
    </div>
  );
}
