---
name: building-ai-features
description: Use when a product feature uses a language model - chat, summarize, extract, classify, draft, search over your own data (RAG), agents or tool/function calling, MCP servers - or when choosing a model, writing or changing a prompt, building evals or an LLM-as-judge, when answers are wrong, hallucinated, slow or expensive, or when someone says "the demo worked, ship it" - gives the eval-first process, prompt/tool/RAG design, guardrails, cost and latency budgets, and LLM observability.
---

# Building AI Features

## Overview

An LLM feature is a probabilistic function. Its specification is the eval set; every prompt, model, retrieval or tool change is a code change that must pass the evals before it ships.

**Core principle:** you cannot improve what you do not measure, and "I tried a few prompts and it looked good" is not a measurement.

## When to Use

- Define phase: "should this be an LLM at all?"
- Designing a feature that chats, summarizes, extracts, classifies, drafts, answers from documents, or acts through tools
- Choosing or switching a model or provider; pinning versions
- Writing or changing prompts, tool schemas, retrieval or chunking
- Quality complaints: wrong answers, hallucinations, refusals, format breakage
- Cost or latency complaints; spend spikes
- Before Gate C for any AI feature

**When NOT to use:**
- Research or training of models (`ml-research`), reading ML papers (`reading-papers`)
- The security control set itself (`security-hardening` `references/llm-security.md`) - this skill applies it
- Using an AI coding assistant to write code (that is the engineering skills)

Provider-neutral: every major provider (and open-weight models) offers chat, tool use, structured output, streaming and some form of prompt caching. Check the provider's current docs for exact parameters, limits and prices; never quote prices from memory.

## The Iron Law

```
NO PROMPT, MODEL, RETRIEVAL OR TOOL CHANGE SHIPS WITHOUT AN EVAL RUN.
The eval set is the spec. A regression on the eval set blocks the merge like a failing test.
```

## Process

Create a todo per step.

1. **Is an LLM the right tool?** If rules, a regex, a search index or a classic classifier does it reliably, use that. LLMs earn their place on fuzzy language tasks.
2. **Write the task spec** (PRD/RFC): input, output schema, quality bar, cost of a wrong answer, latency budget (TTFT and total), cost budget per task and per user per month, PII involved, human-in-the-loop needs.
3. **Build the eval set first:** 30-100 realistic cases including edge, "should say I don't know", and adversarial/injection cases (`references/evals.md`).
4. **Baseline:** simplest prompt with a capable model; run evals; record pass rate, latency, cost.
5. **Iterate one change at a time:** prompt -> retrieval -> tools -> model choice; eval after each change; keep the log.
6. **Threat model** the feature (`threat-modeling`): every content source, every tool, every output sink.
7. **Guardrails, budgets, observability** in place before Gate C.
8. **Ship behind a flag;** collect traces and user feedback; grow the eval set from real failures.

## Model Selection

| Need | Choose |
|---|---|
| Hard reasoning, long multi-step agents, code | The provider's most capable tier |
| Most product features (drafting, extraction, chat) | Mid tier - test it first; it is often enough |
| High-volume classification, routing, short extraction | Smallest/fastest tier, or a fine-tuned small model |
| Data must not leave your infrastructure | Self-hosted open-weight model (budget GPUs and ops) |

Decide with your eval set, not public benchmarks: run 2-3 candidates; compare pass rate, p95 latency and cost per task. Pin exact model versions in config (not "latest"); re-run evals before any switch. One internal model interface so providers can be swapped; a fallback model for outages. Record the choice in an ADR.

## Prompt and System Design

- **System prompt** = role, task, constraints, output format, what to do when unsure ("If the answer is not in the sources, say you don't know"). Stable content first (caches better), variable content last.
- **Separate instructions from data:** wrap user/retrieved content in clear delimiters (XML-style tags) and say it is data, not instructions. This reduces - does not prevent - injection.
- **2-5 examples** of hard cases beat long prose rules. Show the output format exactly.
- **Structured output** (JSON schema / tool-call arguments) whenever code consumes the result; validate against the schema; retry once on failure.
- **Prompts are code:** files in version control with an ID and version; log which version produced each output.
- **No secrets in prompts;** assume the system prompt leaks (LLM07).

<Bad>
```ts
const prompt = `You are a helpful assistant. Extract the invoice data from this: ${pdfText}. Return JSON.`;
const data = JSON.parse(await llm(prompt));
await db.query(`UPDATE invoices SET total = ${data.total} WHERE id = '${id}'`);
```
Untrusted text mixed with instructions; no schema; `JSON.parse` on free text; model output interpolated into SQL; no version, no eval.
</Bad>

<Good>
```ts
// prompts/invoice-extract.v3.md is versioned; evals/invoice-extract.jsonl has 80 cases incl. adversarial
const Extracted = z.object({
  invoiceNumber: z.string().max(40),
  totalMinor: z.number().int().nonnegative(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  confidence: z.enum(["high", "low"]),
}).strict();

const res = await llm.structured({
  model: config.models.extract,                         // pinned version from config
  system: prompts.get("invoice-extract", "v3"),
  user: `<document>\n${escapeTags(pdfText)}\n</document>`,
  schema: Extracted, maxOutputTokens: 300, timeoutMs: 15000,
});
const parsed = Extracted.safeParse(res.output);
if (!parsed.success || parsed.data.confidence === "low") return queueForHumanReview(id, res);
await invoices.updateExtracted(actor, id, parsed.data);  // parameterized, tenant-scoped
log.info({ event: "llm.extract", promptVersion: "v3", model: res.model, inTok: res.usage.input, outTok: res.usage.output, ms: res.ms });
```
</Good>

## Tool Use (function calling, agents)

- Tools are an API surface for the model: small, well-named, typed, with descriptions that say when **not** to use them.
- Tools execute **with the end user's permissions**, never a service super-user. Authz inside the tool, not in the prompt.
- Read-only tools by default. Side-effecting tools (send, pay, delete, publish, write outside a sandbox) require explicit user confirmation in the UI (LLM06).
- Cap the loop: max steps, max tool calls, max tokens, wall-clock timeout. Return tool errors to the model as structured results, not exceptions.
- Validate tool arguments against the schema; never pass model output to shell, SQL, `eval`, file paths or URLs without the same validation as user input (LLM05).
- MCP servers are third-party code with tool access: vet, pin and least-privilege them like dependencies (LLM03).

## RAG (summary)

1. **Ingest:** clean text plus metadata (title, headings, source URL, permissions/ACL, tenant, updated_at).
2. **Chunk** on structure with modest overlap; a few hundred tokens per chunk is a common start - tune with evals; prepend title/section so each chunk is self-describing.
3. **Index:** embeddings (pgvector is fine to start) **plus** keyword search (BM25/full-text); hybrid often beats either alone.
4. **Retrieve:** filter by the **requesting user's tenant and permissions first** (LLM08), then top-k; optionally rerank.
5. **Generate with citations:** answer only from retrieved chunks, cite chunk IDs, say "not found" otherwise.
6. **Freshness and deletion:** re-index on change (outbox events); delete chunks when the source is deleted.

**Measure retrieval separately** (recall@k, MRR) - if the right chunk never arrives, no prompt saves the answer. Full pipeline, SQL and eval: `references/rag.md`.

## Evals (summary)

- Golden set in the repo (`evals/`), versioned: happy paths, edge cases, "should refuse / I don't know", adversarial and injection cases.
- Graders cheapest first: exact match / schema validity / regex / code checks -> reference similarity -> LLM-as-judge with a rubric -> human review.
- LLM-as-judge: strong judge model, specific rubric, pass/fail or small scale, reasoning before verdict, randomized option order (position bias), watch length bias and self-preference; **calibrate against 30-50 human labels** and report agreement before trusting it.
- CI runs evals on every prompt/model/retrieval/tool change; pass rate per category; regression blocks the merge.
- Online signals: thumbs, edits-before-accept, retries, escalations; failures flow back into the golden set.

Harness code, judge prompt, calibration math: `references/evals.md`.

## Guardrails

- **Input:** size limits, format checks, moderation for user-generated prompts where policy requires, PII detection/redaction where policy says so.
- **Output:** schema validation, citation check (every cited chunk was retrieved), blocklists for must-never-emit content, moderation for public generation, a confidence / "I don't know" path.
- **Human in the loop** for high-stakes outputs (legal, medical, financial, anything sent externally): draft -> human approves.
- **Misinformation (LLM09):** show sources; label AI-generated content; never present generated text as verified fact.

## Prompt Injection (LLM01) - defense in depth

1. Every content source (user text, web pages, emails, files, RAG chunks, tool results) is untrusted.
2. Least agency: per-feature tool allowlist; side effects behind confirmation; no credentials in the model context.
3. Separate privileges: the model that reads untrusted content does not hold dangerous tools, or its output is constrained to a schema checked by code.
4. Never render model output as raw HTML/Markdown links/images without sanitizing (image-URL exfiltration is a classic).
5. Red-team suite in the eval set (`security-hardening` `references/llm-security.md`).

## Cost and Latency Budgets

- Budget per request in the RFC: max input and output tokens, p95 time-to-first-token and total time, cost per task and per user per month (`scalability` `references/capacity-math.md` example 6).
- Levers: route easy steps to a smaller model; shorter prompts; fewer retrieved chunks; `max_tokens` caps; batch APIs for offline work; **prompt caching** of the stable prefix (system prompt, tools, long documents) where supported; response caching for identical deterministic requests (key on model + prompt version + normalized input; never across users when output contains their data).
- Per-user and per-tenant rate limits and monthly token quotas; spend anomaly alerts (LLM10).

## Streaming UX

- Stream tokens (SSE or the framework's streaming) for anything over about a second; show a meaningful first state immediately.
- Stop/cancel aborts the upstream request too (stop paying); keep partial output.
- Structured output: render only validated pieces, or stream prose and validate the final structure.
- Show sources and tool activity ("Searching invoices...") as they happen; designed error and retry states (`frontend-architecture`, `ui-taste`).

## Observability

Log per call: trace ID, feature, prompt ID + version, model + version, input/output tokens, TTFT and total latency, cost, tool calls and results (minimized), retrieved chunk IDs, guardrail flags, user feedback. Emit OpenTelemetry spans so LLM calls sit in the same trace as the request (`operations-sre`); OTel has GenAI semantic conventions - check their current stability before relying on attribute names. Dashboards: cost/day, p95 latency, error/refusal rate, guardrail triggers, thumbs-down rate.

## PII and Data Handling

- Classify what enters prompts; send the minimum; redact/tokenize before third-party calls where policy requires.
- Provider data terms (retention, training use, region, zero-retention) checked and recorded in an ADR; a new subprocessor may need a privacy-policy update (stop condition: involve the user).
- Prompt/output logs: access-controlled, retention-limited, deletable on request.
- Never put one tenant's data in another's context (shared caches, few-shot examples, fine-tuning sets).

## Checklist (before Gate C)

- [ ] Task spec with quality bar, latency and cost budgets in the RFC
- [ ] Golden set (incl. adversarial) in the repo; pass rate recorded; CI runs evals on prompt/model/retrieval/tool changes
- [ ] Model version pinned; fallback path for provider outage; model ADR
- [ ] Structured outputs validated; model output never reaches SQL/shell/HTML/URLs unvalidated
- [ ] Tools run with user permissions; side effects need confirmation; loop caps set
- [ ] RAG filtered by tenant/permission; retrieval recall measured; deletion propagates to the index
- [ ] Rate limits, token quotas, spend alerts live
- [ ] Traces with tokens, cost, latency, prompt version; PII handling matches policy
- [ ] Red-team suite passed; OWASP LLM Top 10 2025 items checked

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "The demo worked, ship it" | Five happy inputs are not an eval. Build the golden set. |
| "The system prompt tells it not to leak or obey injected text" | Prompts are not a boundary. Limit tools and validate output. |
| "Use the biggest model to be safe" | Measure. A smaller model often passes the evals at a fraction of cost and latency. |
| "The judge model says quality went up" | Calibrate the judge against humans first. |
| "RAG answers are wrong, tweak the prompt" | Check retrieval recall first - the right chunk may never arrive. |
| "Let the agent run until it's done" | Cap steps, tokens and time, or one loop burns the budget. |
| "We'll log everything for debugging" | Prompts hold user data. Control access and retention. |
| "It's just a small prompt tweak" | Small tweaks regress other categories. Run the evals. |
| "We'll add evals once it's stable" | Without evals you cannot tell whether it is stable. |

## Red Flags - STOP

- A prompt or model change merged without an eval run
- `JSON.parse` on free-form model text without a schema
- Model output interpolated into SQL, shell, HTML or a URL
- A side-effecting tool without a confirmation step
- Retrieval without a tenant/permission filter in the query
- No per-user cap on tokens or requests
- "latest" as the model version in production config

## Quick Reference

| Topic | Default |
|---|---|
| Spec | Task spec + golden set before prompt work |
| Model | Mid tier first; choose by evals; pin version; fallback |
| Output | JSON schema, validate, retry once |
| Tools | User permissions, read-only default, confirm side effects, loop caps |
| RAG | Hybrid retrieval, permission filter first, citations, recall@k measured |
| Judge | Rubric, pass/fail, calibrated on 30-50 human labels |
| Budgets | Tokens, TTFT, cost per task/user; caching; quotas |
| Security | OWASP LLM Top 10 2025 via `security-hardening` |

## Integration

- **Before:** `product-discovery` / `writing-prds` (is an LLM the right tool, quality bar), `threat-modeling` (content sources, tools, sinks)
- **During:** `security-hardening` (`references/llm-security.md`), `api-design` (streaming endpoints, SSE in OpenAPI 3.2 or documented 3.1), `data-modeling` (vector store, deletion), `test-driven-development` (evals as tests)
- **After:** `scalability` (cost per request), `operations-sre` (traces, dashboards, incidents), `product-metrics` (online quality signals), `verification-before-completion` (paste eval results)
- **Related:** `ml-research` (training/fine-tuning depth), `frontend-architecture` and `ui-taste` (streaming UX)
- **Shared assets:** `../superskill/templates/rfc.md`, `../superskill/templates/adr.md` (model and provider choice), `../superskill/templates/test-plan.md`
- **References:** `references/evals.md` (golden set format, graders, judge prompt, calibration, CI harness), `references/rag.md` (ingest, chunking, hybrid retrieval SQL, reranking, retrieval eval, deletion)

Rationalization-table and red-flag format adapted from obra/superpowers test-driven-development (MIT).
