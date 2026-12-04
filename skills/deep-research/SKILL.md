---
name: deep-research
description: Use when a question needs several sources to answer well - "research X", "what's the state of the art in", "compare A vs B vs C", "is it true that", "what does the evidence say", literature reviews, market or technology landscapes, choosing between tools or approaches, fact-checking a claim, or any answer that must cite sources and say how confident it is.
---

# Deep Research

## Overview

Research is turning a question into a defensible answer: every claim traceable to a source, every source weighed by quality, disagreements surfaced rather than averaged away, and a confidence level the reader can act on.

**Core principle:** Decompose the question, search wide then deep, triangulate every load-bearing claim across independent sources, and write the answer with inline citations and calibrated confidence.

## When to Use

- "Research / investigate / look into X", "what's the current state of Y"
- Comparing options (libraries, models, vendors, methods) with evidence
- "Is it true that ...?", fact-checking a statistic or a quote
- Literature review around a topic (call `reading-papers` for each key paper)
- Anything the user will make a decision on, where a wrong fact is costly

**When NOT to use:**
- One fact with one authoritative source (a version number from official docs) -> just look it up and cite it
- Analyzing the user's own data -> `data-analysis`
- One paper in depth -> `reading-papers`
- Product/user discovery with real users -> `product-discovery`

## The Iron Law

```
NO CLAIM WITHOUT A CITATION; NO LOAD-BEARING CLAIM WITHOUT TWO INDEPENDENT SOURCES OR A PRIMARY ONE
```

"Load-bearing" = the recommendation or conclusion changes if it is false. If you only have one secondary source, the claim gets "low confidence" and the report says so. Never cite a URL you did not open in this session. Never invent a citation, title, author, number or quote.

## The Process

Create a todo per step (and per sub-question in step 1).

### Step 1 - Frame and decompose

1. Restate the question in one sentence, with scope: time window, geography, domain, what decision it feeds.
2. Ask the user only if a missing piece would change the research plan (e.g. "for production at what scale?"). Otherwise state assumptions.
3. Split into 3-7 sub-questions that are each answerable by search. Mark which are load-bearing.

Example: "Should Jarvis use Whisper or a cloud STT for voice?" ->
(a) accuracy of candidate models on conversational English + Turkish (load-bearing), (b) latency on a laptop CPU/GPU for local models (load-bearing), (c) cost per hour for cloud APIs, (d) privacy terms of cloud APIs (load-bearing for Jarvis), (e) licensing of local models.

### Step 2 - Plan sources per sub-question

Use the hierarchy in `references/source-quality.md`. Short version:

| Tier | Examples | Use for |
|---|---|---|
| 1 Primary | official docs, specs/standards (RFC, W3C, ISO), source code, datasets, original papers, laws/filings, the vendor's own pricing page | facts about the thing itself |
| 2 Peer-reviewed / systematic | journals, top venues with review, meta-analyses, official statistics | empirical claims |
| 3 Expert secondary | reputable technical blogs by practitioners with data, textbooks, established news with named sources | context, synthesis, pointers to tier 1 |
| 4 Community | forums, Stack Overflow, GitHub issues, Reddit, HN | real-world gotchas, bug reports - treat as anecdotes |
| 5 Low | SEO content farms, unsourced listicles, AI-generated summaries, marketing | leads only; never cite as evidence |

For each sub-question, name the tier-1 source you expect to exist and go there first.

### Step 3 - Search wide, then deep

See `references/search-strategies.md` for query patterns. Loop:

1. **Wide:** 3-5 varied queries per sub-question (synonyms, the jargon term and the plain term, "vs", "benchmark", "limitations", "site:" official domain, the year). Skim results; collect candidate sources.
2. **Deep:** open the best 2-4 candidates fully. Extract claims with exact quotes/numbers into notes (step 4).
3. **Snowball:** follow citations backwards (what does the good source cite?) and forwards (who cites it, what followed).
4. **Stop** a sub-question when new sources only repeat known claims (saturation), or when you hit the budget - and record the gap.

### Step 4 - Take notes as evidence records

One record per claim, not per source:

```
Claim: <model> supports Turkish transcription.
Source: <URL> (tier 1, official model card), accessed 2026-12-04
Quote/number: "<exact text>"
Date of source: 2023-11
Supports sub-question: (a)
Notes: no WER for conversational speech given
```

Keep records in a scratch file (`research/<topic>/notes.md`) or the Jarvis brain. Paraphrase in the final report; keep quotes in notes so claims stay checkable.

### Step 5 - Triangulate and check recency

For every load-bearing claim:
- [ ] Two independent sources agree, or one tier-1 primary source states it directly. Independent = not citing each other or the same press release.
- [ ] **Recency:** date of the source and of the fact. Software versions, prices, model rankings, laws and APIs change - prefer sources from the last 12 months for fast-moving topics and check the official page for the current state. Write "as of <date>".
- [ ] **Number provenance:** trace statistics back to the original study/dataset; note sample, method and year. Many "studies show" numbers dissolve here.
- [ ] **Incentives:** vendor benchmarks of their own product, sponsored content - discount and look for an independent replication.

### Step 6 - Handle contradictions

When sources disagree, do not average or pick the convenient one:
1. Check if they measure the same thing (different versions, settings, populations, definitions, dates).
2. Prefer the higher tier, more recent, more transparent method.
3. If still unresolved, report both with the reason they differ and what would settle it.

Example (hypothetical numbers): "Benchmark A reports model X at 5.1% WER, Benchmark B at 9.8%. A uses read speech (LibriSpeech test-clean), B conversational audio; for Jarvis (conversational), B is the relevant number. Confidence: medium."

### Step 7 - Assign confidence

| Level | Meaning |
|---|---|
| High | multiple independent high-tier sources agree; recent; method sound |
| Medium | one strong source, or several weaker that agree; some uncertainty in applicability or date |
| Low | single secondary source, conflicting evidence, or old / indirect evidence |
| Unknown | no adequate source found - say so; this is a finding |

Give a confidence per key finding and one for the overall answer.

### Step 8 - Write the report

Use `references/research-report-template.md`. Requirements:
- **Answer first** (bottom line up front) in 2-5 sentences with the overall confidence.
- **Inline citations** at the claim: `... supports Turkish [1]` or `... ([OpenAI model card](url), 2023)`. A sources list at the end is in addition, not instead.
- Findings per sub-question with confidence levels.
- Contradictions and gaps section - what you could not verify.
- Recommendation tied to the user's decision, with what would change it.
- Dates: "as of 2026-12-04" for anything time-sensitive.

In Jarvis, publish the report with `show_artifact` (kind `markdown`; comparison matrices as kind `table`), give a 5-line summary in chat, and save durable conclusions with `brain_put` (slug `research/<topic>`).

## Fact-Check Mode (single claim)

For "is it true that ...?" use a shortened loop:

1. Restate the claim precisely: who, what number, when, where. Vague claims get split into checkable parts.
2. Find the origin: search the exact phrase/number in quotes; follow links back to the first appearance.
3. Read the origin: does it say what is claimed? Common failures: number from a different population or year, correlation reported as causation, a projection reported as a measurement, a quote stripped of its qualifier.
4. Look for independent confirmation or refutation (tier 1-2).
5. Verdict: **Accurate / Mostly accurate (detail wrong) / Misleading (true number, false implication) / False / Unverifiable**, with the origin cited inline and one sentence on why.

Example: "DQN used a replay memory of 1 million frames." -> Origin: Mnih et al. 2015, Nature, Methods ("used a replay memory of 1 million most recent frames"). Independent: DeepMind's released `run_gpu` script sets `replay_memory=1000000`. Verdict: Accurate (high).

## Parallel Subagents

Use subagents (the Agent/Task tool) when sub-questions are independent and each needs > ~5 searches. Do not use them for a 3-search question - coordination costs more than it saves.

Per subagent brief (self-contained; they do not see this conversation):
- the one sub-question, scope, and why it matters to the decision
- the source-tier rules and "never cite what you did not open; never invent"
- output format: evidence records (claim, URL, tier, date, quote/number) + a confidence + gaps
- a budget (e.g. "<= 15 searches / pages")

The lead then: merges records, de-duplicates, triangulates across subagents' sources, resolves contradictions, and writes the report. Spot-check at least one citation per subagent by opening it yourself - subagent summaries can drift from their sources.

## Worked Example (abridged)

Question: "What's the best way to evaluate RL algorithms with few seeds?"

Bad:
> Researchers recommend using at least 10 seeds and reporting the mean. Many papers show this is best practice.

(Unsourced, vague "researchers", no confidence, and partly wrong: the key paper recommends interval estimates and IQM, not just the mean.)

Good:
> **Answer (confidence: high):** Report aggregate performance with interval estimates rather than point estimates - specifically the interquartile mean (IQM) across runs x tasks with stratified-bootstrap 95% CIs, plus performance profiles ([Agarwal et al. 2021, arXiv 2108.13264](https://arxiv.org/abs/2108.13264), NeurIPS 2021 Outstanding Paper). Their analysis shows the median has high uncertainty even with 50 runs, while IQM gives much tighter CIs. Library: `rliable`.
> **Gap:** no consensus minimum seed count; the paper argues for reporting uncertainty at whatever n you have.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "I know this already" | Your knowledge has a cutoff and blends sources. Verify, cite, and date it. |
| "The first result answers it" | First result = best SEO, not best evidence. Find the primary source. |
| "Two blogs agree, so it's confirmed" | If both copy the same press release, that is one source. Check independence. |
| "The sources disagree, I'll split the difference" | Find out why they disagree; the reason is usually the finding. |
| "No source found, I'll infer it" | Then label it as your inference with low confidence, separately from sourced claims. |
| "A citations list at the end is enough" | Readers cannot check which claim rests on which source. Cite inline. |
| "This is old but probably still true" | Check the current official page. Prices, APIs and rankings change monthly. |

## Red Flags - STOP

- A citation you have not opened in this session
- A number without a date, sample, or original source
- A recommendation resting on a single tier-4/5 source
- No contradictions found on a contested topic (you have not looked)
- All sources from the vendor whose product you are evaluating
- Confidence "high" on something you could not verify from a primary source
- Report starts with background instead of the answer

## Quick Reference

| Step | Output |
|---|---|
| Frame | one-sentence question + scope + decision |
| Decompose | 3-7 sub-questions, load-bearing marked |
| Sources | tier-1 target per sub-question |
| Search | wide (3-5 queries) -> deep (2-4 pages) -> snowball |
| Notes | evidence records with quote, URL, date, tier |
| Triangulate | 2 independent or 1 primary per load-bearing claim |
| Confidence | high / medium / low / unknown per finding |
| Report | answer first, inline citations, gaps, recommendation |

## Integration

- **Calls:** `reading-papers` for each key paper; `data-analysis` when a source provides data you should re-analyze; `math-reasoning` to check a derivation.
- **Feeds:** `product-discovery`, `choosing-a-stack`, `writing-prds`, `positioning` (competitor landscape), `ml-research` (SOTA baselines).
- **Templates:** `references/research-report-template.md`, `references/source-quality.md`, `references/search-strategies.md`.
- **Jarvis:** report via `show_artifact` (markdown/table), memory via `brain_put` / `brain_search` (search the brain first - you may have researched this before).

---
Skill format (Iron Law, rationalizations, red flags) follows obra/superpowers conventions (MIT).
