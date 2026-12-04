---
title: {{title}}
slug: {{slug}}
version: 0.1.0
status: draft
positioning: docs/superskill/marketing/positioning.md
created: {{date}}
---

# Copy deck: {{title}}

<!-- Contract between marketing and frontend. Keys are stable:
     <page>.<section>.<element>. Components render keys; they never invent copy.
     Changing a key's meaning after freeze = contract change (bump version, tell PM).
     Every claim needs a source; no fake logos, testimonials or numbers. -->

## home

| Key | Copy | Limit | Notes / source |
|---|---|---|---|
| `home.meta.title` | | 60 chars | SEO title |
| `home.meta.description` | | 160 chars | |
| `home.hero.headline` | | 60 chars | from messaging roof |
| `home.hero.subheadline` | | 140 chars | |
| `home.hero.cta_primary` | | 24 chars | verb + outcome |
| `home.hero.cta_secondary` | | 24 chars | optional |
| `home.proof.items` | | | real, permissioned only |
| `home.problem.body` | | | customer words |
| `home.how.step1.title` | | | |
| `home.how.step1.body` | | | |
| `home.features.f1.title` | | | feature -> benefit |
| `home.features.f1.body` | | | |
| `home.faq.q1.question` | | | from objections |
| `home.faq.q1.answer` | | | |
| `home.cta_final.headline` | | | |

## app (microcopy)

| Key | Copy | Notes |
|---|---|---|
| `app.empty.<screen>.title` | | says what to do next |
| `app.error.<code>.message` | | what happened + how to fix |

## proof.todo

Proof to collect before launch (quotes, case studies, numbers with source):
- ...

## Changelog

| Version | Date | Change |
|---|---|---|
| 0.1.0 | {{date}} | First draft |
