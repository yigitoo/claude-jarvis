# Licensing quick reference

Not legal advice - read each LICENSE file for your situation. Checked against the repositories in December 2026.

| Library | License | Commercial apps | Selling/redistributing the components themselves |
|---|---|---|---|
| Motion | MIT | Yes | Yes (MIT terms). Motion+ is a separate paid product |
| GSAP | "Standard no-charge license" (gsap.com/standard-license) - free incl. all plugins and commercial use | Yes | Not MIT: read the standard license before redistributing or building animation tools/products on it |
| AutoAnimate | MIT | Yes | Yes |
| shadcn/ui | MIT | Yes | Yes |
| Radix Primitives | MIT | Yes | Yes |
| Base UI | MIT | Yes | Yes |
| coss ui / Origin UI | MIT | Yes | Yes |
| Magic UI | MIT | Yes | Yes (free components; Magic UI Pro is separate) |
| Motion Primitives | MIT | Yes | Yes |
| **React Bits** | **MIT + Commons Clause** | **Yes** | **No** - can't sell, sublicense or redistribute the components (alone, bundled, or ported); tool exports also can't be sold as packs |
| **Animate UI** | **MIT + Commons Clause** | **Yes** | **No** - same restriction |
| Sonner | MIT | Yes | Yes |
| Vaul | MIT | Yes | Yes |
| cmdk | MIT | Yes | Yes |

## Practical rules
- Building a SaaS, client site, or internal tool: everything above is fine.
- Building a **template, theme, starter kit or UI kit that you sell**: exclude React Bits and Animate UI components (or get permission/Pro licenses), and keep attribution for MIT libraries.
- Open-sourcing your app: MIT libs are fine; Commons Clause components can be included in your app's source but don't publish them as a standalone component collection.
- Paid tiers exist (Motion+, Magic UI Pro, React Bits Pro): never assume the user has them; use free items unless told otherwise.
