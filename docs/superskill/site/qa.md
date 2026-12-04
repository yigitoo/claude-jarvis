# Browser QA: jarvis.yigito.com (apps/jarvis-site/dist)

Method: `browser-qa`. The scripted Playwright and Chrome run served `dist/` over HTTP (axe-core 4.x, html-validate 11.25). Viewports were 1440x900 and 390x844, in dark and light. The runner script lives in the session scratchpad, not in the repository.

| Check | Result |
|---|---|
| axe, dark/light x 1440/390, after scrolling every section and opening every tab panel | PASS, 0 violations in all 4 runs |
| html-validate `index.html`, `404.html` | PASS |
| Initial transfer | 362 KB uncompressed (gsap 68K, html 50K, two variable fonts 85K, first webp 34K). Only the hero is eager. |
| CLS over load plus one full demo loop | 0.035 |
| Horizontal overflow at 390 | none (scrollWidth 390) |
| Copy button: clipboard, "Copied", live-region announcement | PASS. Failure is now announced too. |
| ARIA tabs (app viewer, OS): arrows, Home/End, automatic activation | PASS |
| App viewer: all 5 tab images render (light and dark via `<picture>`) | PASS |
| Windows tab shows the `irm ... \| iex` line and the experimental note | PASS |
| Manual steps `<details>` opens | PASS |
| Every control at least 44 px tall | PASS |
| `/install.sh` and `/install.ps1` served from the site root | PASS (200, copied at build) |
| Unknown path renders 404 | PASS |
| Reduced motion: one still frame with the approval card, no loop | PASS |
| Hero pauses offscreen and on a hidden tab | PASS (timeline time frozen) |
| Pause control stops and resumes the hero and wire, 44 px, keyboard | PASS (dark and light) |
| Focus ring visible and unlike its field (hero, skills, app viewer, install) | PASS (dark and light) |
| ui-taste slop scan | score 0 (clean) |

Screenshot critique (three iterations):

- **it1**: mobile overflowed to 447 px, and the approval card covered the status line.
- **it2**: the reports image was illegible, skill links were 32 px targets, and the install line wrapped `| sh` onto its own line at 1440.
- **it3 / final**: the stage lift is computed, the reports screenshot is full width, the skills are a plain index with one link, the install line sits on one line, and a pause control was added.

Final screenshots are in `docs/jarvis/screenshots/site-*.png`:

- full pages and first screens at 1440 and 390, in dark and light;
- the hero at three loop points (listening, thinking, approval) at deviceScaleFactor 2.
