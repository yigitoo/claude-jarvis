# Discovery: names, descriptions, keywords

Part of `writing-skills`. Load when writing or changing a skill's name or description, when a skill is not being picked up for tasks it should handle, or when two skills compete for the same trigger.

## How agents find skills

1. At session start the agent sees every skill's `name` and `description` (roughly 100 tokens each), nothing else.
2. A task arrives; the agent matches it against descriptions (and, in this pack, the fallback table in `superskill/references/routing.md`).
3. It opens the SKILL.md it chose and scans the overview and headings.
4. It loads references and examples only when the SKILL.md tells it to.

So: the description decides **whether** the skill is read; headings and the overview decide **whether it is followed**; references are read only if SKILL.md routes to them at the right moment.

## The description

**Purpose:** answer "should I read this skill right now?" - nothing more.

Rules:

- Start with `Use when`. Third person (it is injected into a system prompt).
- Concrete triggers: situations ("before merging a branch"), symptoms ("passes alone, fails in the suite"), user phrases ("ship it", "is this paper any good"), artifacts ("an OpenAPI contract"), error text.
- Include the moments of temptation: "when tempted to...", "before saying done", "after a fix did not work".
- Optionally end with a short "- gives X" clause naming the deliverable, not the steps.
- **Never summarize the process.** "Write a test, watch it fail, write code" lets the agent skip the skill and follow the summary. Agents demonstrably do this: a review skill described as "code review between tasks" got one review, though the body required two.
- Technology-agnostic unless the skill is technology-specific - then say so in the trigger ("Use when building with React Router...").
- Most common trigger first; Claude Code truncates long listings, and readers skim.
- <= 1024 characters (hard, Agent Skills spec and pack checker). 300-700 is typical in this pack.

```yaml
# BAD - workflow summary
description: Use when debugging - reproduce, trace to root cause, form a hypothesis, then fix with a test.
# BAD - too abstract
description: Use for async stuff.
# BAD - names a symptom of one technology for a general skill
description: Use when tests use setTimeout and are flaky.
# GOOD
description: Use when tests are flaky, pass alone but fail in the suite, depend on timing, or hang in CI - before adding sleeps, retries or bigger timeouts.
```

## Keyword coverage

Put the words a searching agent would use into the description and the headings:

- Error messages and log text: `ECONNRESET`, "Hook timed out", "hydration mismatch".
- Symptoms: flaky, hanging, slow, leak, drift, duplicate, double charge.
- Synonyms: timeout/hang/freeze; cleanup/teardown/afterEach; review/audit/check.
- Tools and file types: Playwright, `EXPLAIN ANALYZE`, `.github/workflows`, OpenAPI.
- User vocabulary, not only expert vocabulary: "make it faster" next to "p95 latency".

## Naming

- Lowercase, hyphenated, equal to the folder, <= 64 characters, no double hyphens.
- Verb-first or gerund, naming the activity or the core insight: `writing-plans`, `shipping-releases`, `systematic-debugging`, `condition-based-waiting` - not `plan-utils`, `release-stuff`, `debugging-techniques`.
- Distinct from every existing pack name (see `pack-conventions.md`).

## Avoiding trigger collisions

Two skills whose descriptions match the same task make selection random. When adding a skill:

1. List the 3-5 task phrasings it should own.
2. Check them against `superskill/references/routing.md` and the descriptions of neighbors (`grep -h '^description:' skills/*/SKILL.md`).
3. Resolve overlaps by scoping each description and adding "when NOT to use - use `<other>` instead" to both bodies. Example: `performance-optimization` (find and fix the slow part) vs `scalability` (targets, load tests, capacity).

## Headings and overview

- The overview's first sentence states the core principle; the second says what the skill produces.
- Headings use the words agents search for ("Finding a polluting test", not "Advanced").
- Put the core rule (or, in a discipline skill, the Iron Law) and the process near the top; reference tables at the bottom.

## Token budgets

| Kind | Budget |
|---|---|
| Description | 300 chars or fewer; checker warns above 500, errors above 1024 |
| SKILL.md | under 500 words where possible; hard limit 20,000 bytes; no minimum |
| Router `superskill/SKILL.md` | 600 words or fewer (checker error) |
| Reference file | focused on one topic; no fixed size |
| Router row | one line |

Check: `wc -w -c skills/<name>/SKILL.md`. Cut by moving detail to references, pointing to `--help`, cross-referencing other skills, and deleting duplicate examples - not by deleting the worked example or the rationalizations table.

## Testing discovery

Retrieval tests (fresh agent, all pack descriptions visible, no hint about which skill): give 5 realistic task prompts that should trigger the skill and 3 that should not. Count correct picks. A miss on a should-trigger prompt means a missing keyword or a collision; a false pick means the description is too broad.

Adapted from obra/superpowers writing-skills discovery reference (MIT).
