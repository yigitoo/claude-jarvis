/** About two short sentences: what fits the HUD's big caption in two lines. */
export const CAPTION_CHARS = 150;

/**
 * Groups sentences into caption pages of up to `max` characters (a longer sentence gets a page
 * of its own), as lists of sentence indexes.
 */
export function captionPages(sentences: readonly string[], max = CAPTION_CHARS): number[][] {
  const pages: number[][] = [];
  let page: number[] = [];
  let len = 0;
  sentences.forEach((s, i) => {
    const add = s.length + (page.length ? 1 : 0);
    if (page.length && len + add > max) {
      pages.push(page);
      page = [];
      len = 0;
    }
    page.push(i);
    len += page.length === 1 ? s.length : add;
  });
  if (page.length) pages.push(page);
  return pages;
}

/** The page holding sentence `index`, as text. */
export function captionAt(sentences: readonly string[], index: number, max = CAPTION_CHARS): string {
  const pages = captionPages(sentences, max);
  const page = pages.find((p) => p.includes(index)) ?? pages[0] ?? [];
  return page.map((i) => sentences[i]).join(" ");
}
