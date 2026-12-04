---
id: {{ID}}
title: "{{TITLE}}"
status: draft
date: {{DATE}}
---

<!-- status: draft | approved. Approved decks are a contract: frontend work orders consume keys listed here
(Contract / Interfaces -> Consumes: "copy-deck: home.*"). Change copy here, never directly in components.
Key format: <page>.<section>.<element>[.<variant>] - lowercase, dot-separated, stable once shipped.
Guidance: playbooks/marketing/copywriting.md, playbooks/marketing/seo.md. -->

# Copy deck: {{TITLE}}

| Field | Value |
|---|---|
| Positioning | `docs/superskill/marketing/positioning.md` |
| Page goal (one conversion) | |
| Audience / awareness level | <!-- unaware | problem-aware | solution-aware | product-aware --> |
| Main traffic sources | |
| Primary CTA event | <!-- e.g. signup_started --> |
| Consumed by | <!-- WO-xxxx --> |

## Voice and tone

- Voice: <!-- trait, not that | trait, not that | trait, not that -->
- Tone for this page: 
- Banned words: revolutionary, seamless, cutting-edge, best-in-class, leverage, unlock, supercharge
- Reading level / language rules: 

## Copy

<!-- status per key: draft | approved. max = character limit (check on mobile). Variants for experiments use a suffix: .b, .c -->

### Meta

| Key | Text | Max | Notes | Status |
|---|---|---|---|---|
| `{{SLUG}}.meta.title` | | 60 | Unique; intent first, brand last | draft |
| `{{SLUG}}.meta.description` | | 160 | Pitch for the click | draft |
| `{{SLUG}}.meta.og_image_alt` | | 120 | | draft |

### Hero

| Key | Text | Max | Notes | Status |
|---|---|---|---|---|
| `{{SLUG}}.hero.eyebrow` | | 40 | Optional | draft |
| `{{SLUG}}.hero.headline` | | 70 | From messaging-house roof | draft |
| `{{SLUG}}.hero.headline.b` | | 70 | Experiment variant (optional) | draft |
| `{{SLUG}}.hero.subheadline` | | 160 | Mechanism / for whom | draft |
| `{{SLUG}}.hero.cta_primary` | | 25 | Verb + outcome | draft |
| `{{SLUG}}.hero.cta_secondary` | | 25 | | draft |
| `{{SLUG}}.hero.risk_reducer` | | 60 | e.g. "No credit card required" (only if true) | draft |
| `{{SLUG}}.hero.image_alt` | | 150 | | draft |

### Social proof

| Key | Text | Max | Notes | Status |
|---|---|---|---|---|
| `{{SLUG}}.proof.bar_label` | | 60 | Real logos/metrics only | draft |

### Problem

| Key | Text | Max | Notes | Status |
|---|---|---|---|---|
| `{{SLUG}}.problem.heading` | | 70 | Customer words | draft |
| `{{SLUG}}.problem.body` | | 300 | | draft |

### How it works

| Key | Text | Max | Notes | Status |
|---|---|---|---|---|
| `{{SLUG}}.how.heading` | | 60 | | draft |
| `{{SLUG}}.how.step1.title` | | 40 | | draft |
| `{{SLUG}}.how.step1.body` | | 140 | | draft |
| `{{SLUG}}.how.step2.title` | | 40 | | draft |
| `{{SLUG}}.how.step2.body` | | 140 | | draft |
| `{{SLUG}}.how.step3.title` | | 40 | | draft |
| `{{SLUG}}.how.step3.body` | | 140 | | draft |

### Value pillars

| Key | Text | Max | Notes (proof) | Status |
|---|---|---|---|---|
| `{{SLUG}}.pillar1.title` | | 50 | | draft |
| `{{SLUG}}.pillar1.body` | | 200 | | draft |
| `{{SLUG}}.pillar2.title` | | 50 | | draft |
| `{{SLUG}}.pillar2.body` | | 200 | | draft |
| `{{SLUG}}.pillar3.title` | | 50 | | draft |
| `{{SLUG}}.pillar3.body` | | 200 | | draft |

### Testimonials

| Key | Text | Max | Source / permission | Status |
|---|---|---|---|---|
| `{{SLUG}}.testimonial1.quote` | | 240 | Real person, permission on file | draft |
| `{{SLUG}}.testimonial1.attribution` | | 80 | Name, role, company | draft |

### FAQ / objections

| Key | Text | Max | Objection addressed | Status |
|---|---|---|---|---|
| `{{SLUG}}.faq.q1.question` | | 100 | | draft |
| `{{SLUG}}.faq.q1.answer` | | 400 | | draft |

### Final CTA

| Key | Text | Max | Notes | Status |
|---|---|---|---|---|
| `{{SLUG}}.final_cta.heading` | | 70 | Restate the promise | draft |
| `{{SLUG}}.final_cta.button` | | 25 | Same action as hero primary | draft |

### Microcopy (forms, errors, empty states, toasts)

| Key | Text | Max | Notes | Status |
|---|---|---|---|---|
| `{{SLUG}}.form.email.label` | | 30 | | draft |
| `{{SLUG}}.form.email.error_invalid` | | 80 | Say how to fix it | draft |
| `{{SLUG}}.empty_state.body` | | 160 | Point to the next action | draft |

## Appendix

### Headline candidates

1. 

### Objection list

| Objection | Answer | Where it lives (key) |
|---|---|---|
| | | |

### Claims needing proof or legal review

- [ ] 
