# CI/CD - Pipelines, Environments, Deploys, Rollback

GitHub Actions syntax is used for examples; the stages are the same on GitLab CI, CircleCI, Buildkite or a platform's build system. Pin third-party actions by full commit SHA in real use (`security-hardening` `references/secrets-and-supply-chain.md`); placeholders below read `@<sha>`.

## 1. Principles

- **Build once, promote the same artifact** (image digest) through staging and production. Config differs only by environment variables and secrets.
- **Main is always deployable.** Small PRs, short-lived branches, required checks.
- **Fast feedback first:** cheapest checks run first and fail fast.
- **Deploys are boring:** automated, repeatable, observable, reversible.
- **Migrations are a separate, expand-only step** that runs before the new code and works with the old code (`data-modeling`).

## 2. Environments

| Env | Purpose | Data | Deploy trigger |
|---|---|---|---|
| Local | Development | Synthetic seed | Developer |
| CI | Tests in containers (Testcontainers / services) | Ephemeral, synthetic | Every push |
| Preview | Per-PR review by PM/QA (`browser-qa`) | Synthetic seed | PR opened/updated |
| Staging | Production-like verification, load tests, drills | Synthetic or masked; production-like volume for load tests | Merge to main |
| Production | Users | Real | Promotion of the staging-verified artifact (auto or approved) |

Never copy production PII into lower environments without masking (`data-modeling`).

## 3. Pipeline

```yaml
name: ci
on:
  pull_request:
  push: { branches: [main] }
permissions: { contents: read }
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }

jobs:
  checks:                         # fast: < 3 min
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<sha>
        with: { fetch-depth: 0 }
      - uses: actions/setup-node@<sha>
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
      - run: npm run lint && npm run typecheck
      - run: npm run test:unit
      - uses: gitleaks/gitleaks-action@<sha>      # secret scan of the PR commits (check the action's license terms for orgs)
        env: { GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }} }

  integration:                    # real DB, contract tests, migrations on a fresh DB
    needs: checks
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:17
        env: { POSTGRES_PASSWORD: test }
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U postgres" --health-interval 5s --health-retries 10
    env: { DATABASE_URL: postgres://postgres:test@localhost:5432/postgres }
    steps:
      - uses: actions/checkout@<sha>
      - uses: actions/setup-node@<sha>
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
      - run: npm run db:migrate           # proves migrations apply from zero
      - run: npm run test:integration
      - run: npm run test:contract        # responses validated against the OpenAPI spec
      - run: npx @stoplight/spectral-cli lint docs/superskill/contracts/*.openapi.yaml

  security:
    needs: checks
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<sha>
      - run: npm audit --audit-level=high       # or OSV-Scanner
      - run: semgrep scan --config p/default --error   # or Opengrep / CodeQL workflow

  build:
    if: github.ref == 'refs/heads/main'
    needs: [integration, security]
    runs-on: ubuntu-latest
    permissions: { contents: read, packages: write, id-token: write }
    outputs: { digest: ${{ steps.push.outputs.digest }} }
    steps:
      - uses: actions/checkout@<sha>
      - id: push
        uses: docker/build-push-action@<sha>
        with: { push: true, tags: "ghcr.io/acme/billing:${{ github.sha }}" }
      - run: trivy image --exit-code 1 --severity HIGH,CRITICAL ghcr.io/acme/billing@${{ steps.push.outputs.digest }}
      - run: syft scan ghcr.io/acme/billing@${{ steps.push.outputs.digest }} -o cyclonedx-json > sbom.cdx.json
      - uses: actions/upload-artifact@<sha>
        with: { name: sbom, path: sbom.cdx.json }

  deploy-staging:
    needs: build
    environment: staging
    runs-on: ubuntu-latest
    steps:
      - run: ./deploy/migrate.sh staging                                  # expand-only migrations first
      - run: ./deploy/release.sh staging ghcr.io/acme/billing@${{ needs.build.outputs.digest }}
      - run: ./deploy/smoke.sh https://staging.example.com                 # health + key journeys

  deploy-production:
    needs: [build, deploy-staging]
    environment: production        # protection rules: required reviewers, wait timer, branch restriction
    runs-on: ubuntu-latest
    steps:
      - run: ./deploy/migrate.sh production
      - run: ./deploy/release.sh production ghcr.io/acme/billing@${{ needs.build.outputs.digest }} --strategy canary
      - run: ./deploy/post-deploy-check.sh production                      # see section 6
```

Image tags are for humans; deploys reference the **digest**. Check current major versions of every image and tool before pinning.

## 4. Migrations in CD

- Migration step runs with a separate DB role that has DDL rights; the app role does not.
- Expand-only in the same release as the code that needs it; contract steps in a later release (`data-modeling` `references/migrations.md`).
- `lock_timeout` set; the step fails fast and retries rather than blocking traffic.
- Long backfills are jobs, not migration steps.
- If the migration fails, the deploy stops before new code ships; the old code still works with the partially-applied expand (that is the point of expand-only).

## 5. Deploy strategies in practice

**Rolling (default):** platform replaces instances in batches with readiness gates. Requires old/new compatibility (contracts, migrations, message formats).

**Blue/green:** deploy the new version alongside, run smoke tests against it, switch the router, keep the old one warm for fast switch-back. Budget double capacity briefly.

**Canary:**
1. Route 1-5% of traffic (or internal tenants) to the new version.
2. Compare SLIs between canary and baseline for 10-30 minutes: error ratio, p95/p99, saturation, key business counters.
3. Promote in steps (5% -> 25% -> 50% -> 100%) or abort automatically on regression.

Simple automated canary gate:

```bash
# post-deploy-check.sh (sketch): fail if canary error ratio exceeds baseline by > 0.5 pp or p95 by > 20%
canary_err=$(query 'error_ratio{version="'"$NEW"'"}[10m]')
base_err=$(query 'error_ratio{version="'"$OLD"'"}[10m]')
canary_p95=$(query 'p95{version="'"$NEW"'"}[10m]')
base_p95=$(query 'p95{version="'"$OLD"'"}[10m]')
awk -v ce="$canary_err" -v be="$base_err" -v cp="$canary_p95" -v bp="$base_p95" \
  'BEGIN { if (ce > be + 0.005 || cp > bp * 1.2) exit 1 }' || { ./deploy/rollback.sh; exit 1; }
```

Low traffic makes canary statistics noisy - extend the window or use synthetic traffic for small products.

**Flag-driven release:** code deployed dark; flag ramp per tenant/percentage; the flag is the rollback for behavior; remove the flag after full rollout.

## 6. Post-deploy check (every production deploy)

1. Health and readiness green on all instances.
2. Error ratio and p95 of the new version vs the previous version for 10-30 minutes.
3. Key journeys smoke-tested: synthetic checks, or a quick browser pass of main pages for console errors and visual breakage (`browser-qa`).
4. Queue age, DLQ and job failure rate normal.
5. Mark the deploy done in the release notes (`../superskill/templates/release-notes.md`).

Any regression: **roll back first, investigate second.**

## 7. Rollback

- One command, documented and rehearsed: platform rollback to the previous release, or redeploy the previous digest.
- Rollback must not need a down-migration: expand-only migrations guarantee the previous version still works.
- Data written by the new version must be readable by the old version (additive fields only; new enum values tolerated or not yet written until all instances understand them).
- Feature flags give an instant behavior rollback without a deploy.
- Rehearse in staging at least once per quarter and after pipeline changes.

## 8. Preview environments

- Ephemeral per PR, seeded with synthetic data, protected (auth or unguessable URLs + no indexing).
- Backend previews: share a staging DB only with per-PR schema isolation, or spin up a branchable/ephemeral database; never point previews at production data.
- Torn down automatically on merge/close to save cost.

## 9. Release hygiene

- Changelog / release notes per release (what changed, migrations, flags, rollback notes).
- Semantic versioning for libraries and public APIs; date or SHA versions are fine for services.
- Freeze windows only when nobody can watch the post-deploy check (e.g. late Friday, holidays) - prefer making deploys safe over forbidding them.

## 10. CI health

- Keep PR feedback under ~10 minutes: cache dependencies, parallelize tests, split slow suites, run full e2e on main and nightly if needed.
- Flaky tests are bugs: quarantine with an owner and a due date, never "retry until green" silently.
- Track DORA metrics from the pipeline (lead time, deploy frequency, change fail rate, recovery time, rework rate) - see SKILL.md.
