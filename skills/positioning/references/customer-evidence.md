# Customer evidence for positioning

Reference for `positioning`. Positioning built from the team's opinions produces copy in the team's words. This file is how to collect the customer's words fast.

## 1. Sources, ranked by signal

| Source | What it gives | Effort |
|---|---|---|
| Switch interviews with recent adopters (and recent churners) | Real alternatives, triggers, anxieties, the words they used | 30-45 min each |
| Sales/demo call notes and recordings | Objections, the alternative they are comparing against | Low if recorded |
| Support tickets and in-app feedback | Pains in the product's own vocabulary; what confuses | Low |
| Competitor reviews (G2, Capterra, App Store, Play, Chrome Web Store) | What users of alternatives love and hate, verbatim | Low |
| Community threads (Reddit, HN, Discord, Stack Overflow, niche forums) | Unprompted problem language, "how do I..." | Low |
| Search data (Search Console, autocomplete, "X vs Y", "X alternative") | How people name the problem and category | Low |
| Surveys | Breadth, not depth; good for ranking pains you already know | Medium |

Minimum viable evidence for a first positioning: 5 interviews or 30 relevant review/thread quotes, plus the support inbox.

## 2. Switch interview (JTBD timeline, after Bob Moesta and Chris Spiek)

Interview someone who **recently** switched to you (or away from you, or to a competitor). Recent means memories are concrete. Ask about the past, not hypotheticals. Never pitch.

Timeline prompts:
1. **First thought:** "When did you first realize you needed something different? What was happening that day?"
2. **Passive looking:** "What did you try or look at first? What did you do about it?"
3. **Event / trigger:** "What happened that made you actually start looking for real?"
4. **Active looking:** "What did you compare? What did you search for? Who did you ask?"
5. **Deciding:** "What almost stopped you? What made you sure?"
6. **First use:** "What did you expect in the first week? What surprised you?"
7. **Ongoing:** "What would you use if we disappeared tomorrow?" (this names the real alternative)

Follow-ups that work: "Tell me more about that." "What did you do then?" "Why was that a problem?" "How did you do it before?" Silence also works.

Avoid: "Would you use...?", "Do you like...?", "How much would you pay for...?" - answers about the future are unreliable.

Record (with permission); transcribe; tag quotes with the force they show (push, pull, anxiety, habit) and the alternative named.

## 3. Review mining (one hour)

1. Pick the 2-3 alternatives from step 1 of positioning.
2. Read the 3-star reviews first (most balanced), then 1-2 star (unmet needs), then 5-star (what the category is valued for).
3. Copy verbatim quotes into a sheet: quote, source URL, date, alternative, theme, force.
4. Count themes. A theme that appears across alternatives is either table stakes (if praised) or an opening (if complained about).

Example rows:

| Quote | Source | Alternative | Theme | Force |
|---|---|---|---|---|
| "Every Friday I lose two hours turning Jira tickets into release notes nobody reads" | r/ProductManagement thread, 2026-08 | Manual notes | Time cost | Push |
| "Beamer is fine but someone still has to write everything" | G2 review, 2026-05 | Beamer | Still manual | Push |
| "I'd worry the AI writes something wrong to customers" | Interview #3 | - | Accuracy | Anxiety |

Quote only public content or content you have permission to use. Do not put private customer names in marketing without consent.

## 4. Voice-of-customer bank

Lives in the positioning doc. Format:

```markdown
## Voice of customer
| # | Quote (verbatim) | Who (role, company size; anonymized unless permitted) | Source | Date | Force | Pillar | OK to publish? |
|---|---|---|---|---|---|---|---|
| 1 | "We ship every week and customers still ask if we're alive." | Founder, 12-person B2B SaaS | Interview #2 | 2026-10-14 | Push | Seen where customers are | No (internal) |
```

Uses:
- Problem section copy is paraphrased (or quoted, with permission) from push quotes.
- FAQ answers come from anxiety quotes.
- Headline candidates reuse the customer's nouns and verbs.
- Testimonials are only ever real quotes with written permission (`copywriting` proof rules).

## 5. Turning evidence into positioning inputs

| Evidence pattern | Positioning input |
|---|---|
| "What would you use if we disappeared?" answers | Competitive alternatives (step 1) |
| Praise for something alternatives lack | Unique attribute candidate (step 2) - verify |
| Outcomes people describe after adopting | Value (step 3) and proof |
| Who switched fastest and stayed | ICP traits (step 4) |
| What happened the day they started looking | Trigger events (step 4) |
| What almost stopped them | Anxieties -> FAQ, guarantees (step 5) |
| Words they use to name the tool | Category (step 6) and SEO keywords |

## 6. Bias checks

- **Survivorship:** only talking to happy customers hides why others left. Include 1-2 churned users or lost deals.
- **Leading questions:** if you named the alternative before they did, discard the answer.
- **Founder translation:** quote verbatim; do not "clean up" the language into yours.
- **Small n:** with 5 interviews, report patterns as "3 of 5", not percentages.
- **Recency of evidence:** date every quote; re-check positioning when evidence is more than ~12 months old or the market shifted.
