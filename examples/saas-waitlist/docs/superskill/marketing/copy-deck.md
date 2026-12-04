---
title: Lineup copy deck (v0.1)
date: 2026-11-07
status: final
---

# Copy deck: Lineup v0.1

Consumed by WO-0003 (page, form, confirmation) and WO-0002 (email). Keys are stable; change values freely, never rename a key without a work order. Source: `marketing/positioning.md`. Guidance: `playbooks/marketing/copywriting.md`.

## meta

| Key | Copy | Notes |
|---|---|---|
| `meta.title` | Lineup - the waitlist that tells you who will buy | <= 60 chars |
| `meta.description` | A hosted waitlist with double opt-in and referral signals. See who actually cares before you launch. Free during beta. | <= 155 chars |

## hero

| Key | Copy |
|---|---|
| `hero.eyebrow` | For makers about to launch |
| `hero.title` | The waitlist that tells you who will buy |
| `hero.subtitle` | Lineup counts only confirmed people and shows you who shares - so you launch to an audience you understand, not a spreadsheet of maybes. |
| `hero.cta` | Create your waitlist |
| `hero.proof` | Free during beta. No credit card. Email is the only data we keep. |

## form (hosted page and embed)

| Key | Copy |
|---|---|
| `form.email.label` | Email |
| `form.email.placeholder` | you@example.com |
| `form.consent` | Email me about this launch. I can unsubscribe any time. |
| `form.submit` | Join the waitlist |
| `form.submitting` | Joining... |
| `form.success` | Check your inbox - confirm your email to claim your spot. |
| `form.error.generic` | Something went wrong on our side. Please try again in a minute. |
| `form.error.rate_limited` | Too many tries. Please wait a moment and try again. |

Field-level validation messages come from the API (`errors[].detail`, RFC 9457) and are shown as-is.

## confirm (confirmation page)

| Key | Copy |
|---|---|
| `confirm.title` | You're in. You're #{position} of {total}. |
| `confirm.referral.lead` | Move up 5 spots for every friend who joins and confirms. |
| `confirm.referral.copy` | Copy link |
| `confirm.referral.copied` | Link copied |
| `confirm.share.x` | I just joined the {waitlist} waitlist - join me: |
| `confirm.expired` | This link has expired. We can send you a fresh one. |
| `confirm.resend` | Send a new link |

## email.confirm

| Key | Copy |
|---|---|
| `email.confirm.subject` | Confirm your spot on the {waitlist} waitlist |
| `email.confirm.body` | Hi! Tap the button to confirm your email and see your place in line. The link works for 7 days. If you didn't sign up, ignore this email - you won't hear from us again. |
| `email.confirm.button` | Confirm my spot |

## faq

| Key | Copy |
|---|---|
| `faq.why_confirm.q` | Why do signups have to confirm? |
| `faq.why_confirm.a` | Because a confirmed email is a person who wants to hear from you. Your number gets smaller and truer. |
| `faq.referrals.q` | How do referrals work? |
| `faq.referrals.a` | Each confirmed signup gets a link. When a friend joins through it and confirms, the referrer moves up 5 spots. Self-referrals don't count. |
| `faq.data.q` | What data do you keep? |
| `faq.data.a` | Only the email address and when it confirmed. Ask and we delete it. |
| `faq.price.q` | What does it cost? |
| `faq.price.a` | Nothing during the beta. We'll announce pricing well before it changes. |
