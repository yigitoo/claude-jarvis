import { memo, useMemo } from "react";
import { cx } from "../lib/cx";
import { renderMarkdown } from "../lib/markdown";

/** The only place HTML is injected: always sanitized by DOMPurify inside renderMarkdown. */
export const Markdown = memo(function Markdown({ source, wikilinks, className }: { source: string; wikilinks?: boolean; className?: string }) {
  const html = useMemo(() => renderMarkdown(source, { wikilinks }), [source, wikilinks]);
  return <div className={cx("prose-jv", className)} dangerouslySetInnerHTML={{ __html: html }} />;
});
