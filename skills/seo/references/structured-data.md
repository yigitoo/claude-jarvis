# Structured data (schema.org JSON-LD)

Reference for `seo`. Use JSON-LD in a `<script type="application/ld+json">` block. Describe only content **visible on the page**, generate it from the same data that renders the page, validate it, and do not promise a rich result Google no longer shows.

## 1. Current Google support (checked December 2026)

Google's Search Gallery (developers.google.com/search/docs/appearance/structured-data/search-gallery) lists the features it currently supports, including: Article, Breadcrumb, Carousel, Course list, Dataset, Discussion forum, Education Q&A, Employer aggregate rating, Event, Image metadata, Job posting, Local business, Math solver, Movie, Organization, Product, Profile page, Q&A, Recipe, Review snippet, Software app, Speakable, Subscription and paywalled content, Vacation rental, Video.

Removed or restricted - do not promise these rich results:
- **FAQ** rich results: restricted to well-known government and health sites since August 2023; FAQ is not in the current gallery.
- **HowTo** rich results: removed in 2023.
- June 2025 (Google "Simplifying the search results page"): phased out Book Actions, Course Info, Claim Review, Estimated Salary, Learning Video, Special Announcement, Vehicle Listing. A November 2025 update announced further simplification and removal of related Search Console reporting from January 2026; check the Search Central documentation changelog for the exact list before relying on any type.

The markup itself remains valid schema.org and may be used by other consumers (Bing, AI systems, social previews); removing it is not required. Rankings are not directly affected by markup.

Before promising any rich result in a PRD or work order: open the feature's page in Search Central and confirm it is current.

## 2. Page type -> types

| Page | Types |
|---|---|
| Home / about | `Organization` (+ `WebSite`) |
| SaaS / app landing | `SoftwareApplication` (or `WebApplication`/`MobileApplication` subtypes) |
| Physical or digital product page | `Product` with `offers` |
| Blog post, guide, docs article | `Article` / `BlogPosting` / `TechArticle` |
| Any page with breadcrumbs | `BreadcrumbList` |
| Page with a main video | `VideoObject` |
| Event page | `Event` |
| Author page | `ProfilePage` + `Person` |

## 3. Examples

### Organization + WebSite (home)

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://shiplog.dev/#org",
      "name": "ShipLog",
      "url": "https://shiplog.dev/",
      "logo": "https://shiplog.dev/logo-512.png",
      "sameAs": ["https://github.com/shiplog", "https://x.com/shiplog", "https://www.linkedin.com/company/shiplog"]
    },
    {
      "@type": "WebSite",
      "@id": "https://shiplog.dev/#website",
      "url": "https://shiplog.dev/",
      "name": "ShipLog",
      "publisher": { "@id": "https://shiplog.dev/#org" }
    }
  ]
}
</script>
```

Google retired the sitelinks search box in 2024; do not add `potentialAction` SearchAction expecting it.

### SoftwareApplication (product landing)

```json
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "ShipLog",
  "applicationCategory": "BusinessApplication",
  "operatingSystem": "Web",
  "url": "https://shiplog.dev/",
  "offers": [
    { "@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "USD" },
    { "@type": "Offer", "name": "Team", "price": "29", "priceCurrency": "USD" }
  ]
}
```

Add `aggregateRating` **only** if real ratings are shown on the page and collected according to Google's review snippet guidelines (no self-serving reviews of your own organization).

### Product (with offer and real reviews)

```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "ShipLog Team plan",
  "description": "Unlimited repos, Slack review and email digests.",
  "image": "https://shiplog.dev/og/team.png",
  "brand": { "@type": "Brand", "name": "ShipLog" },
  "offers": {
    "@type": "Offer",
    "url": "https://shiplog.dev/pricing",
    "price": "29.00",
    "priceCurrency": "USD",
    "availability": "https://schema.org/InStock"
  }
}
```

### Article / BlogPosting

```json
{
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "headline": "How we group pull requests into customer-facing changes",
  "image": ["https://shiplog.dev/blog/grouping/cover-1200x630.png"],
  "datePublished": "2026-11-03T09:00:00+01:00",
  "dateModified": "2026-11-20T14:30:00+01:00",
  "author": [{ "@type": "Person", "name": "Mara Okafor", "url": "https://shiplog.dev/team/mara" }],
  "publisher": { "@id": "https://shiplog.dev/#org" }
}
```

`dateModified` changes only when content meaningfully changes; it must match the visible "Updated" date.

### BreadcrumbList

```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Guides", "item": "https://shiplog.dev/guides" },
    { "@type": "ListItem", "position": 2, "name": "Release notes", "item": "https://shiplog.dev/guides/release-notes" }
  ]
}
```

The breadcrumb must also be visible on the page.

### VideoObject

```json
{
  "@context": "https://schema.org",
  "@type": "VideoObject",
  "name": "ShipLog in 90 seconds",
  "description": "Connect GitHub, review drafted entries in Slack, publish the changelog.",
  "thumbnailUrl": "https://shiplog.dev/video/demo-thumb.jpg",
  "uploadDate": "2026-11-28T08:00:00+00:00",
  "duration": "PT1M30S",
  "contentUrl": "https://shiplog.dev/video/demo.mp4"
}
```

## 4. Generating it from data (React/Next.js)

```tsx
function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // escape "<" so content cannot close the script tag
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export default async function PostPage({ params }: { params: { slug: string } }) {
  const post = await getPost(params.slug);           // same source as the visible page
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "BlogPosting",
        headline: post.title, datePublished: post.publishedAt, dateModified: post.updatedAt,
        author: post.authors.map((a) => ({ "@type": "Person", name: a.name, url: a.url })),
        image: [post.coverUrl],
      }} />
      <article>{/* visible content from the same post object */}</article>
    </>
  );
}
```

Escaping `<` matters when any field contains user or CMS content: an unescaped `</script>` inside JSON-LD is an XSS vector.

## 5. Validation

- [ ] Google Rich Results Test (search.google.com/test/rich-results) for Google-supported features.
- [ ] Schema Markup Validator (validator.schema.org) for general schema.org validity.
- [ ] Search Console enhancement reports after deploy (for still-supported types).
- [ ] CI: parse every `application/ld+json` block on key templates as JSON; assert required fields exist; compare key values (headline, price) with the rendered text.

## 6. Rules

- No markup for content users cannot see.
- No fake reviews, ratings, or self-serving organization reviews; violations can lead to manual actions.
- Keep prices, availability and dates in sync with the page.
- One entity, one `@id`; reference it instead of duplicating (`publisher: {"@id": ...}`).
- Rich-result eligibility changes; re-check Search Central before promising one.
