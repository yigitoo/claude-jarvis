import { Link } from "wouter";
import { relative } from "../../../shared/lib/format";
import { Markdown } from "../../../shared/ui/Markdown";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { brainHref, useBrainPage } from "../hooks/useBrain";

export function BrainPageScreen({ slug }: { slug: string }) {
  const page = useBrainPage(slug);
  const p = page.data?.page;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader backHref="/brain" title={p?.title ?? slug} subtitle={<span className="font-mono">{slug}</span>} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto w-full max-w-[68ch] px-4 py-5 wide:px-6">
          {page.isPending ? <Skeleton className="h-48 rounded-lg" /> : null}
          {page.isError ? <Notice tone="danger" title="Couldn't open this page">{page.error.message}</Notice> : null}
          {p ? (
            <p className="mb-4 text-xs text-muted">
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
