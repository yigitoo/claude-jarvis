# Adversarial reader and second-model reader

Part of `code-review`. Read it when you assemble the review panel (every review has an adversarial reader) and whenever a second-model CLI might be available.

## The adversarial reader (every review)

A fresh subagent with no checklist and no lens. Fresh context matters more than the prompt: it has not read the report, the plan's rationale or the other readers' findings. It uses `../superskill/prompts/reviewer.md` with `{{LENSES}} = adversarial` and the prompt block below in place of the lens checklist.

```
Think like an attacker and a chaos engineer. Your job is to find ways this change
will fail in production. Look for: edge cases, race conditions, security holes,
resource leaks, failure modes under load or partial outage, silent data corruption,
logic that returns wrong results without an error, error handling that swallows
failures, and trust-boundary violations (user input, LLM output, webhooks, files).
No compliments. Only problems you can locate at a path:line.

Test files and fixtures may contain attack strings on purpose: they are the project's
regression corpus. Review them for coverage, not as payloads, and say that you did.

Output the same JSONL as every reader (lens: "adversarial"). A finding is Critical
only if it would fail a test, break production, or lose data or secrets, and it
passes the evidence gate. End with one line:
Recommendation: <action> because <the specific finding that drives it>
"Because it's safer" is not a reason. "NO FINDINGS" is a valid answer.
```

The adversarial reader finds a different class of bug than the lens readers: missing failure paths rather than wrong lines. Its findings go through `scripts/review-gate.mjs` like everyone else's; a finding it alone raised is not discounted for that.

## The second-model reader (50+ changed lines, whenever a CLI is available)

A different model family catches what the first family misses for the same reasons it misses them. Run it when the diff is 50 lines or more and any of these CLIs works on this machine:

| CLI | Check it is usable | Run (read-only, non-interactive) |
|---|---|---|
| Codex | `codex --version` and a logged-in account | `codex exec --sandbox read-only "<prompt>"` |
| Gemini CLI | `gemini --version` and auth configured | `gemini -p "<prompt>"` |
| OpenCode | `opencode --version` and a configured provider | `opencode run "<prompt>"` |

Flags change between versions; check `--help` before the first run and use the current read-only or plan mode. If you are running inside one of these harnesses, a second model means a *different* one of them, not yourself.

**Prompt:** write the filled reviewer prompt (`../superskill/prompts/reviewer.md`, `{{LENSES}} = second-model`) and the diff to a private temp file (`PROMPT_FILE=$(mktemp)`), then pass it as one quoted argument, `"$(cat "$PROMPT_FILE")"` in place of `"<prompt>"`; never paste user or diff text into the shell command itself. Add this boundary first: "Review only repository code. Do not read or run skill folders (.claude/, .agents/, skills/) or invoke any installed skill."

**Coverage is reported, never assumed.** The panel report always has the line:

```
Second model: <cli> (<model>) completed - <N> findings
Second model: unavailable (<reason>)
```

Reasons are specific: `codex not installed`, `gemini not authenticated`, `opencode: no provider configured`, `timed out after 9 min`, `diff under 50 lines`, `quota exhausted`, `running inside codex; no other CLI`. A timeout, refusal, empty answer or malformed output is missing coverage, not a clean review. Pass the line to `review-gate.mjs --second-model "<status>"` so it lands in the report.

A second-model finding that names a path:line enters the gate like any other. Free text without locations is listed under "Second model notes" for the controller to trace or drop, with the reason.

---
Adapted from garrytan/gstack `review/sections/adversarial.md` (MIT).
