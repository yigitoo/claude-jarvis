# Deploy, canary, rollback

Part of `shipping-releases` (steps 5-8). Every action here leaves the workspace: each needs the user's go (in Jarvis mode, an approval card - see `jarvis-mode`).

## Before merge

- [ ] CI is green on the **final** commit of the branch, not an earlier one.
- [ ] The PR has the check record, the rulings and the rollback line.
- [ ] You know how this repo deploys: read the CI workflows (`.github/workflows/`, `.gitlab-ci.yml`), platform config (`vercel.json`, `fly.toml`, `netlify.toml`, `render.yaml`, Kubernetes manifests), and the README. Write the deploy path in one line before you start: "merge to main -> GitHub Actions `deploy.yml` -> Fly.io app invoices-prod".
- [ ] First deploy in this repo by this process: dry-run what you can (build the artifact, run migrations against a staging copy) and confirm the steps with the user.

## Merge and deploy

1. Merge with the repo's strategy (squash, merge commit or rebase per `git-workflow`). Never force-push shared branches.
2. Watch the deploy pipeline to completion; read failures, do not retry blindly.
3. Confirm what is running: version endpoint, release tag in the platform, or commit SHA in the build info. "Merged" and "pipeline green" are not "running".
4. Migrations: expand migrations before the code that needs them; contract migrations only after the old code is gone everywhere. While both versions run during a rolling deploy, the database must serve both.

## Progressive exposure

| Strategy | When | Mechanism |
|---|---|---|
| Feature flag ramp | New user-facing behavior | Off -> internal users -> 5% -> 25% -> 100%, watching the canary signals at each step |
| Canary instances | Risky infra or runtime changes | Small share of traffic to the new version first |
| Blue-green | Fast switch-back needed | Two environments, switch the router |
| Dark launch | Load or correctness check without exposure | New path runs, result discarded or compared |

Flags have an owner and a removal date; a flag that lives forever is debt.

## Canary checks

**Baseline first:** before deploying, record for the paths this release touches: error rate, p95 latency, key page load, the core business event rate (e.g. `invoice_sent` per hour), and any console errors on key pages. Without a baseline you cannot tell a regression from normal.

**Watch window:** first 10-15 minutes closely, then at intervals for the first hours; longer for low-traffic products where signals arrive slowly.

| Signal | How | Alert when |
|---|---|---|
| Key pages / endpoints | Load them (headless browser or curl with auth) | Fail to load, 5xx, or render errors |
| New errors | Error tracker, logs filtered to new release | Error types not in the baseline |
| Latency | APM / metrics p95 | Clearly worse than baseline, e.g. > 2x |
| Error rate / SLO burn | Metrics, burn-rate alerts (`operations-sre`) | Above the alert threshold |
| Business events | Analytics, DB counts | Core event at zero or far below normal |

Rules:
- Compare to the baseline, not to absolute numbers.
- A signal must persist across **two consecutive checks** before you call it. One blip is noise.
- Write a short canary report: timestamps, signals, verdict (healthy / degraded / failing).
- On a confirmed critical signal, present options with your recommendation - investigate, keep watching, roll back - and act on the user's choice. If the user has pre-approved "roll back on X", do it and report.

## Rollback paths (fastest first)

1. **Flag off.** Seconds; no deploy. Preferred for new features - which is why risky features ship behind flags.
2. **Redeploy the previous artifact / release.** Minutes; the platform's rollback command or re-running the previous deploy.
3. **Revert commit(s) via a normal PR** when the base branch is protected. Never force-push shared history.
4. **Data:** forward-fix by default. Use a down-migration or restore only if it was tested; a restore loses data written since the backup - say how much.

A rollback is complete only when the previous version is confirmed running and the canary signals return to baseline. Then record: what happened, when, signals, action, time to recover - for the retro and for DORA's failed deployment recovery time.

## After a rollback

- Do not redeploy the same artifact "to see if it was a fluke".
- Reproduce the failure (`systematic-debugging`), fix with a test that fails first, and go through Gate C again (reduced scope is fine: the failed item plus the full suite).
