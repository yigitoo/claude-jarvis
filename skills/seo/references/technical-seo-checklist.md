# Technical SEO checklist

Reference for `seo`. Run before launch, after any migration, and on every release that touches routing, rendering, metadata or redirects. Each item has a verification command or tool so the result is evidence, not belief.

## 1. Crawl and index

- [ ] **robots.txt** at the root allows public content; disallows only what must not be crawled (admin, cart, internal search results, API).
- [ ] robots.txt blocks **crawling, not indexing**. To keep a page out of results use `noindex` (meta tag or `X-Robots-Tag` header) and **do not** block that page in robots.txt, or the crawler never sees the `noindex`.
- [ ] No staging rules in production. Release check fails the deploy if production serves `Disallow: /` or a global `noindex`.
- [ ] Staging environments protected by auth (better than robots rules alone).

```txt
# https://example.com/robots.txt
User-agent: *
Disallow: /app/
Disallow: /api/
Disallow: /search
Sitemap: https://example.com/sitemap.xml
```

AI crawlers: decide deliberately whether to allow them (e.g. `GPTBot`, `ClaudeBot`, `Google-Extended` for Gemini training, `PerplexityBot`) and document the decision; blocking some of them can reduce visibility in AI answers. Check each vendor's documentation for current user-agent names.

Verify:
```bash
curl -s https://example.com/robots.txt
curl -sI https://example.com/pricing | grep -i 'x-robots-tag'
curl -s https://example.com/pricing | grep -io '<meta[^>]*robots[^>]*>'
```

## 2. Rendering

- [ ] Indexable pages are server-rendered or statically generated (SSR/SSG/ISR). Client-only rendering is indexed later and less reliably, and other crawlers may not execute JavaScript at all.
- [ ] Main content, title, meta description, canonical, `h1` and structured data are present in the initial HTML.
- [ ] Links are real `<a href="...">` elements (not `onClick` navigation).
- [ ] No content hidden behind interactions the crawler will not perform (tabs are fine if content is in the DOM; "load more" buttons are not).

Verify:
```bash
curl -s -A "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" https://example.com/pricing \
  | grep -io '<title>.*</title>\|<h1[^>]*>.*</h1>\|rel="canonical"[^>]*'
```
Then Search Console > URL Inspection > View crawled page (rendered HTML + screenshot).

## 3. Status codes

| Situation | Code |
|---|---|
| Real page | 200 |
| Permanent move | 301 (or 308) |
| Temporary move | 302 (or 307) |
| Gone for good | 410 (or 404) |
| Not found | 404 - not a 200 "not found" page (soft 404) |
| Maintenance | 503 with `Retry-After` |

- [ ] Monitor 5xx rates; persistent 5xx reduces crawl rate.
- [ ] Empty search/listing pages return 200 with content or `noindex`, not a soft 404 pattern.

## 4. URLs

- [ ] Lowercase, hyphen-separated, human-readable, stable; no session IDs or tracking params in internal links.
- [ ] One trailing-slash convention enforced by redirect.
- [ ] HTTPS only; HTTP 301s to HTTPS; HSTS enabled.
- [ ] One host (www or apex); the other 301s to it.
- [ ] Faceted navigation and sort/filter parameters do not create infinite crawlable combinations: canonical to the base listing, `noindex` filtered views, keep parameters out of internal links, or block parameter patterns in robots only if those URLs carry no value and are not needed for `noindex`.
- [ ] Paginated listings link with crawlable `<a href>` (`?page=2`); each page self-canonical.

## 5. Canonicalization

- [ ] Every indexable page has `<link rel="canonical" href="https://example.com/path">` - absolute, self-referencing on the original.
- [ ] Duplicates (UTM variants, sort orders, print views, syndicated copies) canonical to the original.
- [ ] Canonical, sitemap entries, internal links, hreflang and OG `url` all use the same preferred URL.
- [ ] Canonical is a hint; conflicting signals (internal links to a different version) can make Google pick another. Keep signals consistent.

## 6. Sitemaps

- [ ] XML sitemap(s) list only canonical, indexable, 200-status URLs.
- [ ] `<lastmod>` only when content meaningfully changed (W3C datetime). Google ignores `<priority>` and `<changefreq>`.
- [ ] Limits per sitemaps.org: 50,000 URLs and 50 MB uncompressed per file; sitemap index for more.
- [ ] Referenced in robots.txt; submitted in Search Console and Bing Webmaster Tools.
- [ ] Generated at build time from the route table/CMS; CI test parses it and checks each URL is canonical and 200.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/</loc><lastmod>2026-11-28</lastmod></url>
  <url><loc>https://example.com/pricing</loc><lastmod>2026-11-02</lastmod></url>
</urlset>
```

Bing and other engines also support IndexNow for change notifications; optional.

## 7. Redirects and migrations

- [ ] Redirect map (old URL -> new URL) for every changed URL, one hop, 301.
- [ ] No redirects to the home page for removed content (Google treats as soft 404); redirect to the closest equivalent or return 410.
- [ ] Migration plan: crawl the old site first (Screaming Frog, Sitebulb, or a script over the sitemap), build the map, test it in staging with a script, launch, submit new sitemap, keep old sitemap briefly for discovery, monitor coverage and traffic for 8+ weeks.
- [ ] Domain change: Search Console Change of Address tool; keep redirects for at least a year (longer is better).

```bash
# verify every old URL redirects once to the expected target
while IFS=, read -r old new; do
  got=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$old")
  [ "$got" = "301 $new" ] || echo "FAIL $old -> $got (want 301 $new)"
done < redirects.csv
```

## 8. Performance and mobile

- [ ] Core Web Vitals at p75 field data: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 (details and levers in `frontend-architecture`).
- [ ] Mobile-first indexing: mobile version has the same content, links, structured data and metadata as desktop.
- [ ] No intrusive interstitials covering content on mobile entry.

## 9. Accessibility overlap

Semantic headings, alt text, link text that makes sense out of context, `lang` attribute: accessibility (WCAG 2.2 AA) and machine understanding share the same markup.

## 10. Framework notes

| Framework | Metadata | Sitemap/robots |
|---|---|---|
| Next.js App Router | `export const metadata` / `generateMetadata` per route; `alternates.canonical` | `app/sitemap.ts`, `app/robots.ts` |
| Astro | Head in layout with props; `@astrojs/sitemap` | Integration + `public/robots.txt` |
| Remix / React Router | `meta` export per route | Resource routes |
| SvelteKit | `<svelte:head>` in `+page.svelte`; prerender | Endpoint routes |
| Nuxt | `useSeoMeta` / `useHead` | `@nuxtjs/sitemap` module |

Pitfall common to all: a layout-level canonical that every child route inherits. Set canonical per route.

## 11. Audit commands (quick pass)

```bash
# titles and canonicals of all sitemap URLs
curl -s https://example.com/sitemap.xml | grep -o '<loc>[^<]*' | sed 's/<loc>//' | while read -r u; do
  html=$(curl -s "$u")
  t=$(printf '%s' "$html" | grep -o '<title>[^<]*' | head -1 | sed 's/<title>//')
  c=$(printf '%s' "$html" | grep -o 'rel="canonical" href="[^"]*' | sed 's/.*href="//')
  printf '%s\t%s\t%s\n' "$u" "$t" "$c"
done > seo-audit.tsv
# URLs sharing a title with another URL
awk -F'\t' '{n[$2]++; r[NR]=$0; t[NR]=$2} END {for (i=1;i<=NR;i++) if (n[t[i]]>1) print r[i]}' seo-audit.tsv
# URLs whose canonical is not themselves
awk -F'\t' '$1 != $3' seo-audit.tsv
```

Plus: Lighthouse SEO audit per key template, Search Console Pages (indexing) report, a site crawler for broken links and orphan pages.
