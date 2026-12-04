# AI features (LLMs in the product)

## Purpose / When to use

Build features where a language model does part of the work - chat, summarize, extract, classify, draft, search over your data, agents that call tools - so they are useful, measurable, safe and affordable. Use it from Define (is an LLM the right tool?) through Design (model, prompt, tools, retrieval, evals), Build and Verify.

Security rules for LLM features (OWASP Top 10 for LLM Applications 2025, least agency, output handling) are in `playbooks/backend/security.md` - this playbook applies them; the threat-modeling method is in `playbooks/backend/threat-modeling.md`. Stay provider-neutral: every major provider (and open-weight models) offers chat, tool use, structured output, streaming and some form of prompt caching; check your provider's docs for exact parameters and prices.

```
IRON LAW: NO PROMPT CHANGE SHIPS WITHOUT AN EVAL RUN.
An LLM feature is a probabilistic function. Its spec is the eval set;
"I tried a few prompts and it looked good" is not evidence.
```

## Process

1. **Is an LLM the right tool?** If rules, a regex, a search index or a classic classifier does it reliably, use that. LLMs earn their place on fuzzy language tasks.
2. **Write the task spec**: input, output (schema), quality bar, failure cost, latency and cost budgets, PII involved. Put it in the PRD/RFC.
3. **Build the eval set first** (golden set, below) - 30-100 real-looking cases incl. edge and adversarial ones.
4. **Baseline**: simplest prompt with a capable model; measure.
5. **Iterate** prompt -> retrieval -> tools -> model choice, one change at a time, eval after each.
6. **Guardrails, budgets, observability** before Gate C.
7. **Ship behind a flag**, collect real traces and user feedback, grow the eval set from failures.

## Model selection

| Need | Choose |
|---|---|
| Hard reasoning, long multi-step agents, code | The provider's most capable tier |
| Most product features (drafting, extraction, chat) | Mid tier - test it first; it is often enough |
| High-volume classification, routing, short extraction | Smallest/fastest tier, or a fine-tuned small model |
| Data must not leave your infra | Open-weight model self-hosted (budget for GPUs and ops) |

Decide with your eval set, not benchmarks: run 2-3 candidates, compare quality, p95 latency and cost per task. Pin exact model versions in config (not "latest") and re-run evals before switching. Keep a model abstraction (one internal interface) so you can swap providers, and have a fallback model for outages.

## Prompt and system design

- **System prompt** = role, task, constraints, output format, what to do when unsure ("If the answer is not in the sources, say you don't know"). Put stable content first (it caches better), variable content last.
- Separate **instructions** from **data**: wrap user/retrieved content in clear delimiters (e.g. XML-style tags) and say it is data, not instructions. This reduces - does not prevent - injection.
- Give 2-5 **examples** of hard cases rather than long prose rules. Show the output format exactly.
- Ask for **structured output** (JSON schema / tool-call arguments) whenever code consumes the result; validate against the schema and retry once on failure.
- Keep prompts in version control as files with an ID and version; log which prompt version produced each output.
- No secrets in prompts - assume the system prompt leaks (LLM07).

## Tool use (function calling, agents)

- Tools are your API surface for the model: small, well-named, typed, with descriptions that say when *not* to use them.
- Tools execute **with the end user's permissions**, never a service super-user. Authz check inside the tool, not in the prompt.
- Read-only tools by default. Side-effecting tools (send, pay, delete, publish, write outside a sandbox) require explicit user confirmation in the UI (LLM06 Excessive Agency).
- Cap the agent loop: max steps, max tool calls, max tokens, wall-clock timeout. Return tool errors to the model as structured results, not exceptions.
- Validate tool arguments against the schema; never pass model output to shell, SQL, `eval`, file paths or URLs without the same validation as user input (LLM05).
- MCP servers are third-party code with tool access: vet, pin and least-privilege them like dependencies (LLM03).

## RAG basics (retrieval-augmented generation)

1. **Ingest**: extract clean text (keep titles, headings, source URL, permissions, updated_at as metadata).
2. **Chunk**: split on structure (headings, paragraphs) with modest overlap; a few hundred tokens per chunk is a common start - tune with evals. Keep each chunk self-describing (prepend the doc title/section).
3. **Index**: embeddings in a vector store (pgvector is fine to start) **plus** keyword search (BM25/full-text); hybrid retrieval beats either alone on many corpora.
4. **Retrieve**: filter by the **requesting user's tenant and permissions first** (LLM08), then top-k; optionally rerank.
5. **Generate** with citations: answer only from retrieved chunks, cite chunk IDs, say "not found" otherwise.
6. **Freshness**: re-index on change (outbox events), delete chunks when the source is deleted (privacy deletion includes the vector store - `data.md`).

**Retrieval eval** (separate from answer eval): for each golden question, label the chunks that should be found. Measure recall@k (did the right chunk appear in top k) and MRR. If retrieval recall is low, no prompt will save the answer.

## Evals

- **Golden set**: inputs + expected output or grading rubric, from real (anonymized) data, covering happy paths, edge cases, "should refuse/say I don't know", and adversarial/injection cases. Store in the repo (`evals/`), versioned.
- **Graders**, cheapest first: exact match / schema validity / regex / code checks -> reference-based similarity -> **LLM-as-judge** with a rubric -> human review.
- **LLM-as-judge with care**: use a strong judge model with a specific rubric and a pass/fail or small scale; ask for reasoning before the verdict; randomize option order (position bias); watch for preference for longer answers and for its own family's outputs; **calibrate against 30-50 human labels** and report agreement before trusting it.
- Run evals in CI on every prompt/model/retrieval change; track pass rate per category; a regression blocks the merge like a failing test. OSS harnesses exist (e.g. promptfoo, or a small script with your test runner) - the set matters more than the tool.
- Online: thumbs up/down, edits-before-accept, retries, escalations to humans. Feed failures back into the golden set.

## Guardrails

- **Input**: size limits, language/format checks, moderation for user-generated prompts where your policy requires, PII detection where policy says redact.
- **Output**: schema validation, citation check (every claim cites a retrieved chunk), blocklists for things you must never emit, moderation for public-facing generation, confidence/"I don't know" path.
- **Human in the loop** for high-stakes outputs (legal, medical, financial, anything sent externally): draft -> human approves.
- **Misinformation** (LLM09): show sources, avoid presenting generated text as fact without them, label AI-generated content.

## Prompt injection defenses (LLM01) - defense in depth

No prompt fully prevents injection; design so a successful one can't do much:
1. Treat every content source (user text, web pages, emails, files, RAG chunks, tool results) as untrusted.
2. Least agency: per-feature tool allowlist; side effects behind user confirmation; no credentials in the model context.
3. Separate privileges: the model that reads untrusted content does not hold the dangerous tools, or its output is constrained to a schema checked by code.
4. Don't render model output as raw HTML/Markdown links/images without sanitizing (data exfiltration through image URLs is a classic).
5. Red-team suite in the eval set: direct and indirect injection, system-prompt extraction, tool misuse, cross-tenant retrieval attempts.

## Cost and latency budgets

- Budget per request in the RFC: max input tokens, max output tokens, target p95 time-to-first-token and total time, cost per task and per user per month.
- Levers: smaller model for easy steps (route), shorter prompts, fewer retrieved chunks, `max_tokens` caps, batch APIs for offline work, **prompt caching** of the stable prefix (system prompt, tools, long documents) where the provider supports it, response caching for identical deterministic requests (key on model + prompt version + normalized input; never across users when output contains their data).
- Per-user and per-tenant rate limits and monthly token quotas; alert on spend anomalies (LLM10 Unbounded Consumption).
- Track cost per request alongside the rest of the system (`scalability.md`).

## Streaming UX

- Stream tokens (SSE or the framework's streaming) for anything over about a second; show a meaningful first state immediately.
- Allow **stop/cancel** (abort the upstream request too, to stop paying); preserve partial output.
- Stream structured output carefully: render only validated pieces, or stream prose and validate the final structure.
- Show sources and tool activity ("Searching invoices...") as they happen; error and retry states designed (`frontend/frontend.md`); visual treatment per `frontend/ui-taste/GUIDE.md`.

## Observability

Log per call: trace ID, feature, prompt ID+version, model+version, input/output token counts, latency (TTFT and total), cost, tool calls and results, retrieval chunk IDs, eval/guardrail flags, user feedback. Use OpenTelemetry spans (there are GenAI semantic conventions - check their current status) so LLM calls appear in the same traces as the rest of the request (`operations.md`). Dashboards: cost/day, p95 latency, error/refusal rate, guardrail triggers, thumbs-down rate.

## PII and data handling

- Classify what enters prompts; send the minimum. Redact or tokenize PII before third-party calls where policy requires; re-insert after.
- Check the provider's data terms: retention, training use, region, zero-retention options. Record the decision in an ADR; a new subprocessor may need a privacy-policy update (stop condition: involve the user).
- Logs of prompts/outputs contain user data: access-controlled, retention-limited, deletable on user request.
- Never put one tenant's data in another tenant's context (shared caches, few-shot examples, fine-tuning sets).

## Checklist (before Gate C)

- [ ] Task spec with quality bar, latency and cost budgets in the RFC
- [ ] Golden set (incl. adversarial) in the repo; eval pass rate recorded; CI runs evals on prompt/model changes
- [ ] Model version pinned; fallback path for provider outage
- [ ] Structured outputs validated; model output never reaches SQL/shell/HTML/URLs unvalidated
- [ ] Tools run with user permissions; side effects need confirmation; loop caps set
- [ ] RAG filtered by tenant/permission; retrieval recall measured; deletion propagates to the index
- [ ] Rate limits, token quotas and spend alerts live
- [ ] Traces with tokens, cost, latency, prompt version; PII handling matches policy
- [ ] Red-team suite passed; OWASP LLM items checked (`security.md`)

## Red flags

| Thought | Reality |
|---|---|
| "The demo worked, ship it" | Five happy inputs are not an eval. Build the golden set. |
| "The system prompt tells it not to leak/obey injected text" | Prompts are not a boundary. Limit tools and validate output. |
| "Use the biggest model to be safe" | Measure. A smaller model often passes the evals at a fraction of the cost and latency. |
| "The judge model says quality went up" | Calibrate the judge against humans first. |
| "RAG answers are wrong, tweak the prompt" | Check retrieval recall first - the right chunk may never arrive. |
| "Let the agent run until it's done" | Cap steps, tokens and time, or one bad loop burns the budget. |
| "We'll log everything for debugging" | Prompts hold user data. Control access and retention. |

## Outputs

- Task spec, model ADR, prompt files with versions, eval set + results, tool schemas, guardrail config, budgets and dashboards, red-team results in the release report

## Related

- `playbooks/backend/security.md`, `playbooks/backend/threat-modeling.md`, `playbooks/backend/api-design.md` (streaming endpoints), `playbooks/backend/data.md`, `playbooks/backend/scalability.md`, `playbooks/backend/operations.md`
- `playbooks/frontend/frontend.md`, `playbooks/engineering/tdd.md`, `playbooks/engineering/verification.md`, `playbooks/pm/metrics.md`
