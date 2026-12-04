# SEO

**Purpose:** make the product's public pages findable, understandable and fast for search engines and the people using them - technical foundations first, then content that genuinely answers what the ICP searches for.

**Owner:** Marketing (keywords, content, metadata) with Frontend (rendering, performance, markup). **Phase:** 3 Design (requirements into work orders) -> 5 Build -> 7 Launch -> ongoing.

## When to use

- Any public marketing site, docs site, blog, marketplace/listing pages, or app with public pages.
- "SEO", "rank", "organic traffic", "meta tags", "sitemap", "why isn't Google indexing".
- Skip for apps entirely behind login (but still set titles and `noindex` correctly).

## The Iron Law

```
TECHNICAL SEO IS ACCEPTANCE CRITERIA, NOT A LATER TASK.
```

Titles, canonical URLs, indexability and Core Web Vitals go into frontend work orders as testable criteria at Gate B.

## 1. Technical foundations

**Crawlability and indexing**
- Important content is in the HTML the server returns (SSR/SSG) or reliably rendered; don't hide primary content behind client-only fetches or user interaction.
- `robots.txt` at the root; it controls crawling, not indexing. To keep a page out of results use `<meta name="robots" content="noindex">` (and don't also block it in robots.txt, or the tag is never seen).
- Staging and preview environments: `noindex` plus auth. Never ship production with a leftover `noindex`.
- XML sitemap(s) listing canonical, indexable URLs only, with `lastmod` that reflects real changes; referenced from robots.txt and submitted in Google Search Console / Bing Webmaster Tools.
- Clean URLs: lowercase, hyphenated, stable. Changing a URL means a 301 redirect from the old one.
- Correct status codes: 404 for missing, 410 for removed, 301 for moved, no soft-404s (200 pages that say "not found").

**Canonicalization and duplicates**
- One canonical URL per piece of content: `<link rel="canonical" href="https://...">` absolute, self-referencing on the canonical page.
- Pick one host (www or apex) and HTTPS; redirect the rest.
- Parameterized/filtered pages: canonical to the main version unless the variant deserves to rank on its own.
- Multi-language: `hreflang` alternates on every language version, including a self-reference and `x-default`.

**Performance - Core Web Vitals** (measured at the 75th percentile of real page loads, field data)
| Metric | Good |
|---|---|
| LCP (Largest Contentful Paint) | <= 2.5 s |
| INP (Interaction to Next Paint) | <= 200 ms |
| CLS (Cumulative Layout Shift) | <= 0.1 |

Budgets and techniques live in [`../frontend/frontend.md`](../frontend/frontend.md). Verify with Lighthouse/PageSpeed Insights for lab data and CrUX/Search Console for field data.

**Mobile and accessibility**: responsive layout, readable font sizes, tap targets; semantic HTML (one `h1`, ordered headings, landmarks, alt text). Good accessibility and good SEO overlap heavily.

## 2. On-page metadata

Per indexable page (keys come from the copy deck, see [`copywriting.md`](copywriting.md)):
- `<title>`: unique, primary topic first, brand last; roughly 50-60 characters so it is not truncated.
- `<meta name="description">`: unique, describes the page and gives a reason to click; roughly 150-160 characters. Engines may rewrite it.
- One `h1` that matches the page's intent.
- Open Graph and social: `og:title`, `og:description`, `og:image` (1200x630 is the common size), `og:url`, `og:type`; `twitter:card` = `summary_large_image`. Test with the platforms' preview/debug tools.
- `lang` attribute on `<html>`; favicon and app icons.

## 3. Structured data

- Use schema.org vocabulary in JSON-LD (`<script type="application/ld+json">`).
- Common types: `Organization` (home), `WebSite`, `SoftwareApplication` or `Product` (product pages), `Article`/`BlogPosting` (blog), `FAQPage`, `BreadcrumbList`, `HowTo` only where it fits.
- Markup must describe content visible on the page. Never mark up reviews or ratings you don't display or don't have.
- Validate with Google's Rich Results Test and the Schema Markup Validator. Eligibility for rich results changes; check current Google Search Central docs rather than assuming.

## 4. Content SEO

1. **Research intent, not just keywords.** From positioning: the ICP's problems, the alternatives they compare, the jobs they search for. Group queries by intent (learn / compare / buy / fix).
2. **Map one primary intent to one page.** Avoid two pages competing for the same query.
3. **Write to satisfy the searcher fully** - original insight, real examples, product screenshots, first-hand experience. Thin, rewritten or AI-padded pages do not earn rankings and can hurt the site.
4. **Comparison and alternative pages** ("X vs Y", "Y alternatives") are high-intent: be fair, factual, dated, and sourced.
5. **Internal links**: descriptive anchor text, every important page reachable within a few clicks from the home page, hub pages that link to their cluster.
6. **Freshness**: date articles, update when facts change, prune or merge pages that serve no one.

## 5. Programmatic SEO - with guardrails

Template-generated pages (integrations, locations, templates, use cases) can work when each page has genuinely unique, useful data.
- Each page must answer the query better than a generic page would: real data, real examples, unique content blocks.
- Start with a small batch, check indexing and engagement in Search Console, then scale.
- No near-duplicate pages that differ only by a swapped keyword - that is the "scaled content abuse" pattern search engines penalize.
- Noindex low-value combinations; keep them out of the sitemap.

## Checklist (add as acceptance criteria to frontend work orders)

- [ ] Primary content server-rendered or statically generated
- [ ] Unique `title`, `meta description`, single `h1` per indexable page
- [ ] Absolute self-referencing canonical; one host, HTTPS, redirects in place
- [ ] robots.txt correct; staging is `noindex`; production has no stray `noindex`
- [ ] XML sitemap with canonical URLs, submitted
- [ ] OG/Twitter tags with a real image per key page
- [ ] JSON-LD for Organization + page type, validated
- [ ] Core Web Vitals within the "good" thresholds above (lab now, field after launch)
- [ ] 404 page returns 404; old URLs 301 to new ones
- [ ] `hreflang` set if multi-language
- [ ] Analytics + Search Console verified ([`growth.md`](growth.md))

## Red flags

| Thought | Reality |
|---|---|
| "Block it in robots.txt to deindex it" | robots.txt blocks crawling; use `noindex` (and let it be crawled). |
| "Generate 10,000 pages from a keyword list" | Without unique value per page that is scaled content abuse. |
| "Client-side render everything, Google runs JS" | Rendering is delayed and fragile; other crawlers and link previews often don't run JS. |
| "Add FAQ schema to every page" | Markup must reflect visible, real content. |
| "We'll fix speed after launch" | CWV are acceptance criteria. Fix before Gate C. |
| "Copy competitors' pages and reword them" | Duplicate, low-value, and legally risky. Write from your own expertise. |

## Links

- [`positioning.md`](positioning.md) (intent research starts here), [`copywriting.md`](copywriting.md) (titles/meta keys), [`growth.md`](growth.md)
- Frontend: [`../frontend/frontend.md`](../frontend/frontend.md)
- References: Google Search Central (developers.google.com/search), web.dev Core Web Vitals (web.dev/articles/vitals), schema.org.
