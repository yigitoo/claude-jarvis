# Source Quality

How to weigh a source before you cite it. Use the tier as a prior, then adjust with the checks.

## Tiers

| Tier | Type | Trust for | Watch out for |
|---|---|---|---|
| 1 | **Primary**: official documentation, specs and standards (IETF RFCs, W3C, WHATWG, ISO, IEEE), source code and changelogs, original datasets, the original paper, laws/regulations, company filings, official pricing/terms pages | what the thing is, does, costs, requires - as of its date | marketing language inside docs; docs lagging the code; versioned docs (check the version selector) |
| 2 | **Reviewed / systematic**: peer-reviewed journals and conference papers, systematic reviews and meta-analyses, official statistics agencies, standards-body reports | empirical findings, effect sizes | single studies that were not replicated; preprints presented as published; review != correct (see `reading-papers`) |
| 3 | **Expert secondary**: textbooks, reputable technical blogs with data and methods (engineering blogs, well-known practitioners), quality journalism with named sources, university course notes | synthesis, explanation, pointers to tier 1-2 | opinions presented as facts; outdated posts ranking high |
| 4 | **Community**: GitHub issues/discussions, Stack Overflow, forums, Reddit, Hacker News, Discord logs | real-world bugs, workarounds, "does X actually work in practice" | anecdotes, survivorship, astroturfing; date and version usually missing |
| 5 | **Low**: content farms, unsourced listicles, AI-generated pages, press releases repackaged as news, affiliate "best X" pages | leads to find real sources | never cite as evidence |

## Adjust with these checks (CRAAP-style, adapted)

| Check | Questions | Effect |
|---|---|---|
| Currency | When published/updated? Does the topic move fast (APIs, prices, model rankings, law)? | old + fast-moving -> down one tier or re-verify on the official page |
| Relevance | Same version, population, setting, scale as the user's question? | mismatch -> cite with caveat, lower confidence |
| Authority | Who wrote it; what is their expertise; is the publisher accountable? | anonymous -> down |
| Accuracy | Are methods, data and sources given? Can you check the numbers? Do other sources agree? | unverifiable numbers -> do not use as load-bearing |
| Purpose | Selling something? Vendor benchmark of own product? Sponsored? | conflict of interest -> require independent confirmation |

## Independence

Two sources are independent only if neither derives from the other and they do not share an upstream source (same press release, same study, same vendor benchmark). When ten articles cite one study, you have one source: go read the study.

## Specific source types

- **arXiv preprints:** tier 2 only after review; otherwise tier 2-minus. Check for a published version and its OpenReview thread.
- **Benchmarks / leaderboards:** note the exact benchmark version, date, evaluation settings and whether results are self-reported. Contamination is common for LLM benchmarks.
- **Wikipedia:** good map, not a citation. Follow its references to the primary sources and cite those.
- **LLM answers (including your own memory):** not a source. Use them to generate search queries, then verify.
- **Official statistics:** tier 1-2; check definitions (e.g. how "active user" or "unemployment" is defined) and revisions.
- **Company blog posts about their own product:** tier 1 for what the product claims to do, tier 5 for claims it is better than competitors.
- **Court decisions and laws:** primary, but jurisdiction and date-specific; interpretation needs a legal professional.

## Confidence mapping

| Evidence for a claim | Confidence |
|---|---|
| tier 1 primary states it directly, current | high |
| >= 2 independent tier 2-3 sources agree, recent | high |
| one tier 2-3 source, or agreement among tier 3-4 | medium |
| single tier 4, conflicting sources, old evidence for a fast-moving topic | low |
| nothing adequate | unknown (report as a gap) |
