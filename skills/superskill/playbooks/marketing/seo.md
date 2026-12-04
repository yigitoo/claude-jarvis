# SEO

## Purpose / When to use

Make the product's public pages **discoverable, correctly understood and worth clicking** in search engines (and in AI answer engines that crawl the same signals). Three layers: **technical** (can it be crawled, rendered, indexed?), **on-page** (does each page clearly answer one intent?), **content/programmatic** (do we have pages for the queries our ICP actually types?).

Use when building or changing any public, indexable page (landing, pricing, docs, blog, programmatic pages), at launch prep, and when organic traffic is a goal in the PRD. Frontend implements; marketing specifies; the copy deck holds titles and descriptions.

```
IRON LAW: ONE INDEXABLE URL PER INTENT, RENDERED WITH ITS CONTENT.
Every page that should rank has a unique canonical URL, a unique title and description,
and its main content in the HTML a crawler receives. Everything else is optimization.
```

## 1. Technical SEO

### Crawl and index
- **robots.txt** at the root: allow public content, disallow only what should not be crawled (admin, cart, internal search results). Robots blocks crawling, not indexing - use `noindex` to keep a page out of results, and do not block that page in robots or the crawler never sees the `noindex`.
- **Never ship staging rules to production** (`Disallow: /` or global `noindex`). Add a release check.
- **Status codes**: 200 for real pages, 301 for permanent moves, 404/410 for gone pages (no "soft 404" 200 pages), 5xx monitored.
- **Rendering**: server-render or statically generate indexable pages (SSR/SSG/ISR). Client-only rendered content is indexed later and less reliably. Links are real `<a href>` elements.
- **URLs**: lowercase, hyphenated, stable, human-readable, no session IDs; one trailing-slash convention enforced by redirect; HTTPS only; one host (www or apex) with redirects from the other.
- **Pagination / faceted nav**: crawlable paginated links; prevent infinite filter combinations from being indexed (noindex or canonical to the base, parameters kept out of internal links).

### Canonicalization
- Every indexable page has `<link rel="canonical" href="https://example.com/path">` - absolute URL, self-referencing on the original.
- Duplicates (UTM params, sort orders, print versions, syndicated copies) canonical to the original.
- Canonical, sitemap, internal links and hreflang must all point to the same preferred URL.

### Sitemaps
- XML sitemap(s) listing canonical, indexable, 200-status URLs only; `<lastmod>` only when content actually changed.
- Per-file limits per sitemaps.org: 50,000 URLs and 50 MB uncompressed; use a sitemap index for more.
- Reference the sitemap in robots.txt (`Sitemap: https://example.com/sitemap.xml`) and submit it in Google Search Console and Bing Webmaster Tools.
- Generate from the route table/CMS at build time; test it in CI (valid XML, no non-canonical URLs).

### Performance and Core Web Vitals
Page experience is a ranking signal and a conversion driver. Targets and how to measure (LCP, INP, CLS; field data at the 75th percentile) live in `playbooks/frontend/frontend.md` - do not duplicate them here. Marketing pages get a perf budget in their work order.

### Mobile and accessibility
Mobile-first indexing: the mobile page must have the same content, links, structured data and metadata as desktop. Accessible markup (semantic headings, alt text, labels - WCAG 2.2 AA per `frontend.md`) also helps machines understand the page.

## 2. On-page metadata

Per page (keys live in the copy deck, e.g. `pricing.meta.title`):
- **Title**: unique, primary intent first, brand last ("Pricing - Acme"). Keep roughly under 60 characters so it is not truncated (display is pixel-based; treat as a guideline).
- **Meta description**: unique, a pitch for the click, roughly 150-160 characters; not a ranking factor, but affects click-through.
- **One `<h1>`** matching the intent; logical `h2`/`h3` outline.
- **Open Graph / social**: `og:title`, `og:description`, `og:image` (1200x630 common), `og:url` (canonical), `twitter:card`.
- **Images**: descriptive file names, `alt` text, width/height set (CLS), modern formats, lazy-load below the fold only.
- **Internal links**: descriptive anchor text; every indexable page reachable within a few clicks from the home page; no orphan pages.
- `lang` attribute on `<html>`; favicon; `meta viewport`.

## 3. Structured data (schema.org)

Use JSON-LD in the page, describing content that is **visible on the page**. Validate with Google's Rich Results Test and the Schema.org validator; monitor Search Console enhancement reports.

| Page | Types to consider |
|---|---|
| Home / about | `Organization` (name, url, logo, sameAs), `WebSite` |
| Product / SaaS | `SoftwareApplication` (name, applicationCategory, operatingSystem, offers) or `Product` |
| Blog / docs article | `Article` / `BlogPosting` (headline, author, datePublished, dateModified, image) |
| Breadcrumbs | `BreadcrumbList` |
| Video | `VideoObject` |
| Events | `Event` |

Rules: no markup for content users cannot see; no fake reviews or ratings; keep it in sync with the page (generate it from the same data). Rich-result eligibility for a given type changes over time - check the current Google Search Central docs before promising a rich result.

## 4. Content SEO

1. **Keyword/intent research** from the ICP's language (positioning voice-of-customer bank), Search Console queries, competitor pages, community threads, autocomplete. Classify intent: informational, commercial ("best X for Y", "X vs Y", "X alternative"), transactional, navigational.
2. **Topic map**: one pillar page per core problem, cluster pages for sub-questions, all interlinked. One primary intent per URL - avoid two pages competing for the same query (cannibalization).
3. **Bottom-of-funnel first** for a new product: comparison pages ("X vs [alternative]"), alternative pages, use-case pages, integration pages - honest, factual, kept current.
4. **Quality**: original information (data, examples, screenshots, expertise), clear author, date updated, answers the question early. Thin, mass-produced, or AI-spun pages without added value are a liability.
5. **Refresh**: review top pages quarterly; update facts and `dateModified`; merge/redirect weak overlapping pages.

## 5. Programmatic SEO

Generating many pages from structured data (integrations, templates, locations, "X for [industry]").
- Only when each page has **unique, useful data** for its query - not a template with a swapped keyword.
- Data source -> template -> quality threshold (minimum unique fields/content; below it -> `noindex` or don't generate).
- Each page: unique title/description/h1, canonical, internal links to siblings and the hub, in the sitemap.
- Launch a small batch, check indexing and engagement in Search Console, then scale.
- Watch crawl budget and index coverage; prune pages that never earn impressions.

## 6. International SEO (i18n, hreflang)

- One URL per language/region version (subdirectory `/de/` is usually simplest; ccTLDs or subdomains also work). Do not auto-redirect by IP/Accept-Language without an escape hatch - crawlers must reach every version.
- `hreflang` annotations (in `<head>` link tags, HTTP headers, or the sitemap): each version lists **all** versions **including itself**, with ISO 639-1 language and optional ISO 3166-1 alpha-2 region (`en`, `en-GB`, `pt-BR`), plus `x-default` for the fallback/selector page.
- Annotations must be **reciprocal** and point to canonical URLs; each language version canonicals to itself, not to the default language.
- Translate metadata, structured data, alt text and URLs where sensible; real localization, not just machine translation of the hero.

## 7. Measure

- Google Search Console + Bing Webmaster Tools verified at launch; sitemap submitted.
- Track impressions, clicks, CTR, average position per page/query; index coverage errors; Core Web Vitals report.
- Organic signups tagged in analytics (`playbooks/marketing/growth.md`).

## Checklist (per release touching public pages)

- [ ] robots.txt correct for production; no stray `noindex`
- [ ] Indexable pages server-rendered; 200 status; real links
- [ ] Unique title, description, h1, canonical per page
- [ ] Sitemap regenerated, only canonical 200 URLs, referenced in robots.txt
- [ ] OG/Twitter tags and image
- [ ] JSON-LD valid and matching visible content
- [ ] hreflang reciprocal + x-default (if multilingual)
- [ ] Redirects for any changed URLs (301), no chains
- [ ] CWV budget met (see `frontend.md`)

## Red flags

| Thought | Reality |
|---|---|
| "We'll do SEO after launch" | Redirects, URLs and rendering are architecture. Fix them before traffic arrives. |
| "Block it in robots.txt so it's not indexed" | Blocked pages can still be indexed from links. Use `noindex` and let it be crawled. |
| "Same title on every page is fine" | Duplicate titles confuse ranking and kill CTR. Unique per page. |
| "Generate 10,000 pages from a template" | Thin pages hurt the whole site. Only with unique data per page. |
| "Add review stars schema" | Only for real, visible reviews. Fake markup risks manual action. |
| "The SPA renders fine in my browser" | Check what the crawler gets (View source / URL Inspection). |
| "hreflang on the English page is enough" | Must be reciprocal across every version, including self. |

## Outputs

- SEO section in the PRD or a `docs/superskill/marketing/seo-<slug>.md` plan: topic map, page list with intent, metadata keys, schema types, redirects.
- Frontend work orders with metadata/schema/sitemap acceptance criteria.
- Search Console setup and baseline report.

## Related

- `playbooks/frontend/frontend.md` - rendering, Core Web Vitals, a11y
- `playbooks/marketing/copywriting.md` - titles, descriptions, headings as copy keys
- `playbooks/marketing/positioning.md` - ICP language for keyword research
- `playbooks/marketing/growth.md` - organic attribution
- `templates/copy-deck.md`, `templates/work-order.md`
