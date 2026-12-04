---
name: seo
description: Use when building or changing any public, indexable page (landing, pricing, docs, blog, changelog, comparison or programmatic pages); when organic search is a goal in the PRD; before a launch or a URL/domain/framework migration; when pages are not indexed, rank for the wrong query, show the wrong title or lose traffic; when adding robots.txt, sitemaps, canonicals, hreflang or JSON-LD; or when someone proposes generating thousands of pages. Gives technical, on-page, structured-data, content and international SEO rules plus measurement.
---

# SEO

## Overview

Make public pages **discoverable, correctly understood and worth clicking** - in search engines and in AI answer engines that use the same crawl signals. Three layers: **technical** (can it be crawled, rendered, indexed?), **on-page** (does each page clearly answer one intent?), **content** (do pages exist for what the ICP actually searches?).

**Core principle:** most SEO failures are architecture failures - wrong rendering, duplicate URLs, blocked crawlers, broken redirects - and they are cheap before launch and expensive after. Fix the plumbing before writing more content.

## When to Use

- New or changed public pages; new site; framework or domain migration; URL structure changes.
- Launch prep (`launch-planning` T-14 item).
- PRD names organic traffic or "rank for X" as a goal.
- Symptoms: "Discovered - currently not indexed" in Search Console; staging `noindex` leaked to prod; every page has the same title; SPA pages show empty HTML in View Source; traffic drop after a redesign; two pages competing for one query; a plan to generate 10,000 pages from a template.

**Not for:** paid search campaigns; general web performance work (use `performance-optimization`, though CWV matter here too); writing the page copy (use `copywriting` - titles and descriptions are copy keys).

## The Iron Law

```
ONE INDEXABLE URL PER INTENT, RENDERED WITH ITS CONTENT.
```

Every page that should rank has a unique canonical URL, a unique title and description, and its main content in the HTML the crawler receives. Everything else is optimization.

## The Process

Create a todo per step. Output: an SEO section in the PRD or `docs/superskill/marketing/seo-<slug>.md`.

### 1. Map intents to URLs
- [ ] List target queries from the ICP's language (positioning VoC bank, Search Console, autocomplete, competitor pages, community threads).
- [ ] Classify intent: informational, commercial ("best X for Y", "X vs Y", "X alternative"), transactional, navigational.
- [ ] One primary intent per URL. Two URLs for one intent = cannibalization: merge or differentiate.

| Query cluster | Intent | URL | Page type |
|---|---|---|---|
| "changelog tool", "release notes tool" | Commercial | `/` | Home |
| "headway alternative" | Commercial | `/compare/headway` | Comparison |
| "how to write release notes" | Informational | `/guides/release-notes` | Guide (pillar) |
| "shiplog pricing" | Navigational | `/pricing` | Pricing |

### 2. Get the technical foundation right
- [ ] Run `references/technical-seo-checklist.md` (crawl, render, status codes, URLs, canonicals, sitemaps, robots, redirects, CWV, mobile).
- [ ] Add a release check that fails on stray `noindex` or `Disallow: /` in production.

### 3. On-page metadata (keys in the copy deck)
- [ ] **Title:** unique, primary intent first, brand last ("Pricing - ShipLog"). Keep roughly under 60 characters (display truncation is pixel-based; guideline, not rule).
- [ ] **Meta description:** unique pitch for the click, roughly 150-160 characters. Not a ranking factor; affects click-through; Google may rewrite it.
- [ ] **One `h1`** matching the intent; logical `h2`/`h3` outline.
- [ ] **Open Graph/social:** `og:title`, `og:description`, `og:image` (1200x630 common), `og:url` = canonical, `twitter:card`.
- [ ] **Images:** descriptive file names, `alt`, width/height, modern formats, lazy-load below the fold only.
- [ ] **Internal links:** descriptive anchors; every indexable page reachable in a few clicks; no orphans.
- [ ] `lang` on `<html>`, favicon, viewport meta.

### 4. Structured data
- [ ] JSON-LD describing content **visible on the page**; generated from the same data as the page.
- [ ] Validate (Rich Results Test, Schema Markup Validator); monitor Search Console.
- [ ] Do not promise rich results that Google no longer shows. Examples and the current support status: `references/structured-data.md`.

### 5. Content plan
- [ ] Topic map: one pillar page per core problem, cluster pages for sub-questions, interlinked.
- [ ] New product: **bottom of funnel first** - comparison, alternative, use-case and integration pages; honest, factual, dated.
- [ ] Quality bar: original information (data, examples, screenshots, expertise), clear author, updated date, answer early. Mass-produced or AI-spun pages without added value are a liability (Google's spam policies name "scaled content abuse").
- [ ] Refresh quarterly: update facts and `dateModified`; merge and redirect weak overlapping pages.

### 6. Programmatic pages (only with unique data)
- [ ] Each page has **unique, useful data** for its query - not a template with a swapped keyword.
- [ ] Data source -> template -> quality threshold (minimum unique fields); below threshold -> `noindex` or do not generate.
- [ ] Unique title/description/h1, canonical, links to siblings and hub, in the sitemap.
- [ ] Launch a small batch (e.g. 50), check indexing and engagement for 2-4 weeks, then scale. Prune pages with zero impressions after a few months.

### 7. International (if multilingual)
- [ ] One URL per language/region (subdirectories `/de/` simplest). No forced redirects by IP or `Accept-Language` without an escape hatch - crawlers must reach every version.
- [ ] `hreflang` (link tags, HTTP headers or sitemap): each version lists **all** versions **including itself**, ISO 639-1 language + optional ISO 3166-1 alpha-2 region (`en`, `en-GB`, `pt-BR`), plus `x-default`.
- [ ] Annotations reciprocal, pointing to canonical URLs; each language version canonicals to itself.
- [ ] Translate metadata, structured data, alt text and slugs where sensible.

```html
<!-- on https://example.com/de/preise -->
<link rel="canonical" href="https://example.com/de/preise">
<link rel="alternate" hreflang="de" href="https://example.com/de/preise">
<link rel="alternate" hreflang="en" href="https://example.com/pricing">
<link rel="alternate" hreflang="x-default" href="https://example.com/pricing">
```

### 8. Measure
- [ ] Google Search Console and Bing Webmaster Tools verified at launch; sitemap submitted.
- [ ] Track impressions, clicks, CTR, average position per page/query; index coverage; CWV report.
- [ ] Organic signups attributed in analytics (`growth-experiments`).
- [ ] Baseline before any migration; compare weekly for 8 weeks after.

## Worked Example: SPA pricing page not indexed

Symptom: `/pricing` shows "Crawled - currently not indexed"; Google's cached title is "App".

Investigation (use `systematic-debugging`):
1. `curl -s https://example.com/pricing | grep -i '<title>\|<h1'` -> `<title>App</title>`, no `h1`. Content is client-rendered.
2. URL Inspection -> rendered HTML has the content, but title and canonical are injected late and the canonical points to `/`.

<Bad>
```tsx
// Client-only page; canonical copied from the layout for every route
useEffect(() => { document.title = "Pricing"; }, []);
<link rel="canonical" href="https://example.com/" />
```
</Bad>

<Good>
```tsx
// Next.js App Router: server-rendered metadata per route
export const metadata: Metadata = {
  title: "Pricing - ShipLog",
  description: "Free for one repo. Team plan $29/month for unlimited repos, Slack review and email digests.",
  alternates: { canonical: "https://shiplog.dev/pricing" },
  openGraph: { url: "https://shiplog.dev/pricing", images: [{ url: "/og/pricing.png", width: 1200, height: 630 }] },
};
```
</Good>

Then: page statically generated, request indexing, check coverage in a week.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "We'll do SEO after launch" | URLs, rendering and redirects are architecture. Fix them before traffic arrives. |
| "Block it in robots.txt so it's not indexed" | Blocked pages can still be indexed from links, and the crawler never sees `noindex`. Use `noindex` and allow crawling. |
| "Same title on every page is fine" | Duplicate titles blur intent and kill CTR. Unique per page. |
| "Generate 10,000 pages from a template" | Thin pages hurt the whole site and can be scaled content abuse. Only with unique data per page. |
| "Add review stars schema" | Only for real, visible reviews meeting the guidelines. Fake markup risks a manual action. |
| "The SPA renders fine in my browser" | Check what the crawler gets: View Source and URL Inspection. |
| "hreflang on the English page is enough" | Must be reciprocal across every version, including self. |
| "Add FAQ schema for the rich result" | Google does not show FAQ rich results for most sites. Mark it up only if useful elsewhere; do not promise the result. |
| "Keywords in the meta keywords tag" | Ignored by Google. Spend the time on the content. |

## Red Flags - STOP

- `noindex` or `Disallow: /` anywhere in production config.
- Canonical pointing to a different page for every route (layout-level canonical).
- An indexable page whose `curl` output lacks its main content.
- A changed URL with no 301 from the old one; redirect chains longer than one hop.
- Sitemap containing redirected, 404, `noindex` or non-canonical URLs.
- Programmatic pages where only the keyword changes.
- Structured data describing things not visible on the page.

## Quick Reference

| Item | Rule |
|---|---|
| Title | Unique, intent first, brand last, ~60 chars |
| Description | Unique, ~150-160 chars, a pitch |
| Canonical | Absolute, self-referencing on originals |
| robots.txt | Blocks crawling, not indexing |
| noindex | Needs the page to be crawlable |
| Sitemap | Canonical 200 URLs only; 50,000 URLs / 50 MB per file |
| Redirects | 301 for permanent; one hop |
| hreflang | All versions incl. self, reciprocal, x-default |
| CWV | LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 at p75 |
| JSON-LD | Visible content only; validate |

## Definition of Done Checklist (per release touching public pages)

- [ ] robots.txt correct for production; no stray `noindex`
- [ ] Indexable pages server-rendered or static; 200 status; real `<a href>` links
- [ ] Unique title, description, h1, canonical per page
- [ ] Sitemap regenerated with only canonical 200 URLs; referenced in robots.txt
- [ ] OG/Twitter tags and image
- [ ] JSON-LD valid and matching visible content
- [ ] hreflang reciprocal + x-default (if multilingual)
- [ ] 301s for changed URLs, no chains
- [ ] CWV budget met (`frontend-architecture`)

## Integration

- **Before:** `positioning` (ICP language -> keywords), `copywriting` (titles, descriptions, headings as copy keys).
- **With:** `frontend-architecture` (rendering, CWV, a11y), `performance-optimization`.
- **After:** `growth-experiments` (organic attribution), `content-and-social` (content calendar includes SEO pieces), `launch-planning`.
- **Shared assets:** `../superskill/templates/copy-deck.md`, `../superskill/templates/work-order.md`.

## References

- `references/technical-seo-checklist.md` - crawl, render, status codes, URL rules, robots.txt and sitemap examples, redirects, migrations, framework notes, verification commands.
- `references/structured-data.md` - JSON-LD examples for Organization, WebSite, SoftwareApplication, Product, Article, BreadcrumbList, VideoObject; current Google support status; validation.
