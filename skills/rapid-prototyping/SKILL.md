---
name: rapid-prototyping
description: Use when the user says "spike", "prototype", "quick demo", "proof of concept", "can we even do X", "try this idea", "hack something together", "mock up a UI", "test this API", "play with this model", wants to explore an idea in a notebook, or is deciding whether an idea is worth building properly - and when a prototype is about to be promoted into a real product.
---

# Rapid Prototyping

## Overview

A prototype is an experiment that produces an answer, not a product that produces value. Its only deliverable is the answer to one question, delivered before the timebox ends.

**Core principle:** Name the question, set the timebox, build the least that answers it, show the result, decide. Then throw it away or promote it on purpose - never by drift.

## When to Use

- "Can library/API/model X do Y?" (feasibility spike)
- "What would this look like?" (UI mock, clickable flow)
- "Is this idea worth building?" (demo for a decision)
- Exploring data or a model in a notebook
- Learning by building (a toy implementation of a paper idea)
- A prototype exists and someone says "let's just ship this" (promotion checklist)

**When NOT to use:**
- The answer matters as a measurement (accuracy claim, benchmark, A vs B) -> `ml-research` / `data-analysis`
- The feature is decided and will ship -> `writing-plans` then `test-driven-development`
- The user needs a design decision explored in conversation first -> `product-discovery`

## The Iron Law

```
NO PROTOTYPE WITHOUT A WRITTEN QUESTION AND A TIMEBOX
```

Write both at the top of the prototype (README, first notebook cell, or file docstring) before the first line of code. When the timebox ends, you stop and report - answered, partially answered, or "unanswerable this way" - even if the code is half done.

## The Process

Create a todo per step.

### Step 1 - Define the question

A good prototype question is answerable yes/no or with a number, and names its decision.

| Bad | Good |
|---|---|
| "Build a voice assistant prototype" | "Can Whisper small on CPU transcribe a 10 s clip in < 2 s on the user's laptop? If yes, we go local-first." |
| "Try RAG on our docs" | "Does top-5 BM25 retrieval contain the answer for >= 8 of these 10 real questions? If not, we need embeddings." |
| "Make a dashboard" | "Does the ops lead understand the weekly funnel from this one chart without explanation? (show, ask, observe)" |
| "Play with DQN" | "Can I make a DQN learn CartPole in under 100k steps, and do I understand every line?" |

Also write: **what would make us stop early** (e.g. "API has no streaming -> stop, answer is no").

### Step 2 - Timebox

| Kind | Typical box |
|---|---|
| API/library feasibility spike | 30-90 min |
| UI mock / clickable flow | 1-3 h |
| Notebook exploration | 1-2 h per question |
| ML toy (paper idea on a small problem) | 2-6 h |
| End-to-end demo for a decision | 0.5-2 days |

State the box to the user. At 50%: check whether you are still on the question. At 100%: stop and report.

### Step 3 - Throwaway or evolvable?

Decide explicitly and write it down.

| | Throwaway | Evolvable |
|---|---|---|
| Purpose | answer a question, then delete | first slice of something that will ship |
| Code quality | anything that runs | real structure, tests on core logic, typed boundaries |
| Location | `spikes/<date>-<name>/` or scratch dir, never imported by product code | normal source tree, behind a flag |
| Secrets / data | fake or sample data, env vars | production rules from day 1 |
| Default | **yes** | only if the user agrees the direction is decided |

Throwaway code that "accidentally" ships is the main way prototypes hurt. If unsure, throwaway.

### Step 4 - Pick the fastest stack for the kind

| Kind | Fastest path | Notes |
|---|---|---|
| UI mock | single self-contained HTML file (inline CSS/JS) shown via `show_artifact` kind `html`; or a Vite + React scratch app if it needs real state | defer visual taste to the `ui-taste` skill; fake data inline |
| API spike | one script with `curl` / `httpx` / `fetch`; record raw responses to `samples/` | test auth, rate limits, latency, error shapes - the things docs gloss over |
| Notebook | marimo (`.py`, reactive) or Jupyter + jupytext pairing | conventions below |
| CLI | one Python file with `argparse` (or a Node script) | no packaging until promoted |
| Data pipeline | DuckDB SQL over the raw files (CSV/Parquet) in one script | see `data-analysis` for snippets |
| ML toy | single-file PyTorch script with a dataclass config (model: `ml-research/references/dqn-minimal.py`) | overfit a tiny batch first; CPU-sized |
| LLM feature | one script calling the API with 5-10 real inputs, outputs saved to JSONL | see `building-ai-features` (and the `claude-api` skill for Anthropic APIs) |
| Backend idea | in-memory store + one HTTP route | no auth/DB until the question needs it |

Rules for all kinds: hardcode before you configure, inline before you abstract, sample data before real data, one file before many.

### Step 5 - Build the least that answers

- Start from the riskiest assumption (the part most likely to make the answer "no").
- Fake everything that is not on the question's path (mock data, stubbed auth, hardcoded config).
- Keep a `NOTES.md` or top-of-notebook log: what you tried, what failed, numbers observed. This log is the real deliverable.
- Still never: commit secrets, hit production data/systems with writes, or skip a safety rule because "it's just a prototype".

### Step 6 - Show results live

In Jarvis, put the result on the user's screen with the `show_artifact` MCP tool instead of describing it:

| Result | `kind` | content |
|---|---|---|
| UI mock | `html` | self-contained page; no network (CSP blocks it), inline assets only |
| Numbers per variant | `table` | `{"columns": [...], "rows": [[...], ...]}` |
| Curve / distribution | `chart` | Vega-Lite v5 spec with inline `data.values` |
| Write-up / answer | `markdown` | question, answer, evidence, recommendation |

Update in place by passing the returned `id` (new version) as the prototype evolves; use `placement: "focus"` when the user is waiting for it.

### Step 7 - Stop and report

Stop when: the question is answered; the timebox is hit; an early-stop condition fired; or you notice you are polishing (styling, refactoring, edge cases off the question's path).

Report format:

```
Question: <as written>
Answer: yes / no / partially - <one line>
Evidence: <numbers, screenshots, artifact link>
Surprises: <what we learned that we did not ask>
Cost to do it properly: <rough size>
Recommendation: drop / iterate (next question) / promote (run checklist)
Code: <path>, throwaway|evolvable
```

### Step 8 - Promote to product (only on purpose)

Promotion is a new project that reuses learnings, not a rename of the spike folder. Checklist:

- [ ] Decision recorded: why we are building it (link the prototype report) - hand to `product-intake`
- [ ] Requirements written from what the prototype taught us, not from what it happens to do -> `writing-prds` if needed
- [ ] Plan written -> `writing-plans`
- [ ] Code rewritten or hardened under `test-driven-development`; spike code not imported
- [ ] Hardcoded secrets, URLs, sample data removed; config and error handling real
- [ ] Security review of anything user-facing -> `security-hardening`
- [ ] Data/ML parts re-run with proper protocol -> `ml-research` / `data-analysis`
- [ ] Spike folder archived or deleted

## Notebook Conventions

Notebooks are for exploration and explanation; they rot fast. Rules:

1. **First cell:** title, question, timebox, kind (throwaway/evolvable), date, data source + version.
2. **Restart-and-run-all must work** before you share results. Hidden state from out-of-order execution is the #1 notebook bug.
3. **Imports and config at the top**; seeds set there.
4. **One question per notebook**; split when it grows past ~30 cells.
5. **Functions over copy-pasted cells**; move stable functions to a `.py` module and import.
6. **Outputs out of git:** strip outputs (`nbstripout`) or use text formats.
7. **Raw data read-only**; derived data written to `data/derived/` with the code that made it.
8. **End with a conclusions cell:** answer, evidence, next step.

**marimo** (tested 0.26.1): notebooks are plain `.py` files, reactive (running a cell re-runs dependents), each global variable defined in exactly one cell (prefix `_` for cell-local), so no hidden state.

```bash
marimo edit spike.py                        # create/edit in browser
marimo run spike.py                         # serve as read-only app
python spike.py                             # run as a script (tested)
marimo check spike.py                       # lint
marimo convert old.ipynb -o spike.py        # from Jupyter
marimo export html spike.py -o spike.html   # static snapshot (tested)
```

**Jupyter** with text pairing (tested: jupytext + nbconvert + nbstripout):

```bash
jupytext --set-formats ipynb,py:percent nb.ipynb          # keep a diffable .py twin in sync
jupyter nbconvert --to notebook --execute nb.ipynb --output nb.out.ipynb   # restart-and-run-all check
nbstripout nb.ipynb                                       # remove outputs before commit
```

`py:percent` format: cells separated by `# %%`, markdown cells by `# %% [markdown]`.

## Worked Example

User: "Can we use DuckDB to answer ad-hoc questions over our 3 GB of Parquet logs from the Jarvis app on a laptop?"

Bad: scaffolds a FastAPI service with a query endpoint, a React table component, auth, and Docker - 4 hours in, has not run a single query on the real files.

Good:
```
Question: Can DuckDB run our 5 typical log queries over 3 GB Parquet in < 5 s each on the user's laptop? Yes -> no warehouse needed for now.
Timebox: 45 min. Kind: throwaway (spikes/2026-12-04-duckdb-logs/).
Stop early if: Parquet schema differs per file and needs heavy cleaning.
```
One script: `duckdb.sql("SELECT ... FROM 'logs/*.parquet' ...")` for the 5 queries, timed. Result as a `show_artifact` table (query, rows, seconds). Answer: "Yes - 4/5 under 2 s; the regex query took 11 s (fixable with a derived column). Recommend: no warehouse; promote as a small CLI via `writing-plans`."

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "I'll figure out the question as I build" | Then you are building a product without a spec. Write the question; it takes one minute. |
| "Just 30 more minutes and it'll be done" | The timebox exists for this moment. Report now; ask for more time explicitly. |
| "It works, let's ship the prototype" | It works for the happy path you tried. Run the promotion checklist. |
| "I should set it up properly from the start" | For throwaway work, structure is cost with no return. Decide evolvable explicitly if you want structure. |
| "The notebook ran fine for me" | Out of order, with state you deleted. Restart-and-run-all. |
| "Mocking the data is cheating" | Mock everything off the question's path; use real data only where the question depends on it. |
| "Let me make it look nice first" | Polish answers no question unless the question is about look-and-feel. |

## Red Flags - STOP

- No written question, or the question changed silently mid-build
- Past the timebox without a report
- Adding auth, Docker, CI, a database, or abstractions the question does not need
- Prototype code being imported by product code
- Real credentials or production writes in a spike
- A notebook whose results you have not reproduced with restart-and-run-all
- "We'll clean it up later" about code that is about to ship

## Quick Reference

| Step | Output |
|---|---|
| Question | one sentence + decision + early-stop condition |
| Timebox | stated to the user |
| Kind | throwaway (default) or evolvable, written down |
| Stack | fastest path per kind (table above) |
| Show | `show_artifact` html/table/chart/markdown |
| Report | question / answer / evidence / surprises / cost / recommendation |
| Promote | checklist -> `product-intake`, `writing-plans` |

## Integration

- **Before:** `product-discovery` (is this the right question?), `reading-papers` (toy implementation of a paper idea), `deep-research` (does a solution already exist?).
- **During:** `ui-taste` for UI mocks, `data-analysis` for data spikes, `ml-research` rules for ML toys (overfit a batch, seeds), `building-ai-features` for LLM spikes, `systematic-debugging` when stuck.
- **After:** `product-intake` and `writing-plans` on promotion; `test-driven-development` for the real implementation; `verification-before-completion` before reporting the answer.
- **Jarvis:** `show_artifact` for live results; `brain_put` the prototype report (slug `prototypes/<date>-<name>`) so the learning survives the deleted code.

---
Skill format (Iron Law, rationalizations, red flags) follows obra/superpowers conventions (MIT).
