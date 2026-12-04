# Search Strategies

Query patterns and tactics for finding primary sources fast. Pair with `source-quality.md`.

## Query construction

| Goal | Pattern | Example |
|---|---|---|
| Official source | `site:<official domain> <term>` | `site:pytorch.org torch.compile fullgraph` |
| Current state | add the year or "latest", sort by date where possible | `gymnasium 1.x release notes truncated` |
| Comparison | `A vs B <criterion>`, then search each with "benchmark"/"limitations" | `duckdb vs polars memory larger than RAM` |
| Problems | `<thing> "known issues"`, `<thing> limitations`, `<thing> site:github.com issues` | `rliable arch pandas import error` |
| Exact phrase / error | quote it | `"deprecate_kwarg() missing 1 required positional argument"` |
| Exclude noise | `-site:<domain>` or `-term` | `best vector database -site:medium.com` |
| File type | `filetype:pdf` (reports, papers, specs) | `NeurIPS reviewer guidelines filetype:pdf` |
| Academic | arXiv API, Semantic Scholar search, Google Scholar style queries with author + key term | `Agarwal statistical precipice IQM` |
| Synonyms | jargon AND plain words; old AND new names | "speech-to-text" / "ASR" / "transcription" |

Run 3-5 varied queries per sub-question before going deep; one query is a sample of one.

## Tactics

- **Go to the source of a number.** Search the exact figure in quotes; follow links back to the original study/dataset; check sample, method, date.
- **Snowball backwards:** a good source's references are pre-filtered leads.
- **Snowball forwards:** for papers, Semantic Scholar `/citations`; for software, issues and later releases that changed the behavior.
- **Read the changelog** for "does version X support Y" questions; docs often lag.
- **Check the repo, not the README**, for implementation questions: grep the source for the option or function.
- **Primary vs aggregator:** prefer the vendor pricing page to a "pricing comparison" article; prefer the RFC to the blog that explains it (cite both if the blog explains well).
- **Look for disconfirmation on purpose:** search `<claim> criticism`, `<claim> replication`, `<method> fails`, `<tool> problems`. A finding that survives a search for counter-evidence is stronger.
- **Saturation:** stop a sub-question when 2-3 new sources add nothing new; note it.
- **Fetching tools:** web search for discovery; open pages fully (WebFetch / curl) before citing; for PDFs, download then `pdftotext -layout`; for APIs (arXiv, Semantic Scholar, GitHub via `gh`), prefer structured endpoints over scraping.

## Budget guide

| Question size | Searches | Pages opened fully | Subagents |
|---|---|---|---|
| Quick fact-check | 2-4 | 1-3 | no |
| Focused comparison (3 options) | 10-20 | 6-12 | optional, 1 per option |
| Landscape / literature review | 30-60 | 15-30 | 3-6, 1 per sub-question |

Tell the user the budget for anything above "quick".

## Recency rules of thumb

| Topic | Re-verify if source older than |
|---|---|
| Prices, quotas, API parameters, model lists/rankings | 3 months (check the official page now) |
| Library features/versions | 6 months (check changelog) |
| Best practices in fast fields (LLMs, frontend tooling) | 12 months |
| Math, algorithms, established science | rarely - but check for errata/retractions |
| Law/regulation | always check current consolidated text and effective dates |
