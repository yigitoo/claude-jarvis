/** Keyword scoring over a page: title hits weigh more than body hits; all terms must appear. */
export interface Searchable {
  slug: string;
  title: string;
  body: string;
}

const TITLE_WEIGHT = 5;
const SLUG_WEIGHT = 3;
const MAX_BODY_HITS_PER_TERM = 10;
const MIN_TERM_LENGTH = 2;
const STOPWORDS = new Set(["the", "and", "for", "with", "that", "this", "from", "into", "what", "how", "are", "was", "you", "please", "can", "bir", "ve", "ile"]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= MIN_TERM_LENGTH && !STOPWORDS.has(t));
}

function countHits(haystack: string, term: string): number {
  let n = 0;
  for (let i = haystack.indexOf(term); i >= 0 && n < MAX_BODY_HITS_PER_TERM; i = haystack.indexOf(term, i + term.length)) n++;
  return n;
}

/** Score > 0 means a match. `requireAll` = AND semantics (search); false = OR (context injection). */
export function scorePage(page: Searchable, terms: readonly string[], requireAll: boolean): number {
  if (terms.length === 0) return 0;
  const title = page.title.toLowerCase();
  const slug = page.slug.toLowerCase();
  const body = page.body.toLowerCase();
  let score = 0;
  let matched = 0;
  for (const term of terms) {
    const s = countHits(title, term) * TITLE_WEIGHT + countHits(slug, term) * SLUG_WEIGHT + countHits(body, term);
    if (s > 0) matched++;
    score += s;
  }
  if (requireAll && matched < terms.length) return 0;
  return score * (matched / terms.length);
}
