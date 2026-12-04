# Secrets and Software Supply Chain

Covers OWASP A03 (Software Supply Chain Failures), A08 (Integrity) and ASVS V13 (Configuration). Tool names are examples; check each tool's current version, flags and license before adopting.

## Part 1 - Secrets

### Where secrets live

| Place | Allowed? |
|---|---|
| Secret manager (AWS Secrets Manager, GCP Secret Manager, Azure Key Vault, Vault, Doppler, 1Password) | Yes - default |
| Platform encrypted env vars (Vercel, Fly, Render, Cloud Run) | Yes, for small projects |
| `.env` file locally, git-ignored, with a committed `.env.example` of names only | Yes, dev only |
| Repo, Docker image layers, CI logs, error messages, client bundles, tickets, chat, LLM prompts | Never |

Rules:
- One secret per purpose per environment; production secrets never in staging or dev.
- Least privilege: a DB credential for the app cannot run DDL; an API key is scoped to the operations it needs.
- Rotation schedule written down; rotation tested (it will happen during an incident).
- Short-lived credentials over static ones: OIDC workload identity from CI to cloud, IAM roles for services.
- Client-side code (`NEXT_PUBLIC_*`, `VITE_*`) is public by definition - never prefix a secret that way.

### Load and validate config at boot

```ts
const Env = z.object({
  DATABASE_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32),
  STRIPE_SECRET_KEY: z.string().startsWith("sk_"),
  NODE_ENV: z.enum(["development", "test", "production"]),
});
export const env = Env.parse(process.env);   // crash at start, not at first use; never log env
```

### Secret scanning

| Layer | Tool examples |
|---|---|
| Pre-commit | gitleaks (`gitleaks git --staged` or the pre-commit hook), TruffleHog |
| Push | GitHub push protection / equivalent on other hosts |
| CI on every PR | gitleaks or TruffleHog over the diff |
| Full history, once and per release | `gitleaks git` / `trufflehog git file://. --only-verified` |

```yaml
# .pre-commit-config.yaml (pin rev to a release tag or SHA you have checked)
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.x.y
    hooks: [{ id: gitleaks }]
```

### When a secret leaks

1. **Rotate/revoke immediately** at the provider. Deleting the commit does not help - assume it was scraped within minutes for public repos.
2. Check provider and application logs for use of the leaked credential since the leak time.
3. Remove it from history (git filter-repo) if required, and invalidate caches/forks where possible.
4. Find the root cause (missing scan, copy-paste into config) and add the control.
5. Treat as an incident (`operations-sre` incident runbook) if it was used or the exposure was public.

## Part 2 - Dependencies

### Adding a dependency (checklist for the PR)

- [ ] Needed? Could 20 lines of our code or the standard library do it?
- [ ] Maintained (recent releases, issues answered), adopted, not deprecated
- [ ] Name verified (typosquats: `reqeusts`, `lodahs`); publisher matches the project
- [ ] License compatible with the product
- [ ] Transitive weight acceptable (install size, dependency count)
- [ ] Install scripts reviewed (`npm` lifecycle scripts run arbitrary code)
- [ ] Scanned clean (or findings triaged)

### Lockfiles and installs

- Commit the lockfile. CI uses the frozen install: `npm ci`, `pnpm install --frozen-lockfile`, `yarn install --immutable`, `uv sync --locked`, `poetry install --sync` (check your version), `go mod download` with `go.sum`, `cargo build --locked`.
- Review lockfile diffs in PRs - unexpected new packages or registry URLs are red flags.
- Consider disabling install scripts by default (`npm config set ignore-scripts true`, pnpm's allowlist for build scripts) and enabling them per package.
- Private packages: scoped names and a registry configured per scope to prevent dependency confusion.

### Scanning and updates

| Ecosystem | Auditor |
|---|---|
| Any (lockfile-based) | OSV-Scanner |
| npm/pnpm/yarn | `npm audit` / `pnpm audit` / `yarn npm audit` |
| Python | `pip-audit` |
| Go | `govulncheck` (reachability-aware) |
| Rust | `cargo audit` |
| Containers / IaC | Trivy, Grype |

Updates: Dependabot or Renovate with grouped minor/patch PRs, CI required, auto-merge for patch updates of dev dependencies if tests are strong; security updates prioritized. Track "days since last dependency update" as a hygiene metric.

Triage SCA findings by reachability and exposure: a vulnerable function never called is lower priority, but still gets an accepted-risk entry with expiry - not silence.

### SBOM

Generate an SBOM for every release artifact and store it next to the artifact:

```bash
syft packages dir:. -o cyclonedx-json > sbom.cdx.json        # source tree
syft packages registry.example.com/app@sha256:<digest> -o spdx-json > sbom.spdx.json  # image
```

Use it to answer "are we affected by CVE-X?" in minutes (grep the SBOMs of deployed versions), and for customer/regulatory requests.

## Part 3 - CI/CD pipeline hardening

```yaml
# GitHub Actions example
permissions: { contents: read }               # workflow default: least privilege
on:
  pull_request:                               # not pull_request_target for untrusted code
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<full-commit-sha> # pinned by SHA; Renovate/Dependabot can update pins
        with: { persist-credentials: false }
      - uses: actions/setup-node@<full-commit-sha>
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
      - run: npm test
  deploy:
    if: github.ref == 'refs/heads/main'
    needs: build
    environment: production                   # required reviewers / protection rules
    permissions: { id-token: write, contents: read }   # OIDC to the cloud, no static keys
    runs-on: ubuntu-latest
    steps:
      - uses: aws-actions/configure-aws-credentials@<full-commit-sha>
        with: { role-to-assume: arn:aws:iam::123456789012:role/deploy, aws-region: eu-central-1 }
```

Rules:
- Third-party actions pinned by full commit SHA (tags can be moved).
- `permissions:` set at workflow level to the minimum; elevate per job.
- Never run untrusted PR code with secrets (`pull_request_target` + checkout of the PR head is the classic hole).
- Untrusted input (PR titles, branch names, issue bodies) never interpolated into `run:` scripts - pass via env vars.
- Protected branches: required reviews, required checks, no force-push; deploy only from CI.
- Self-hosted runners never for public repos' untrusted PRs.
- Run OpenSSF Scorecard (weekly) to catch drift; zizmor or actionlint for workflow linting.

## Part 4 - Build integrity and provenance

- Build once in CI; promote the same artifact (image digest) through environments (`operations-sre`).
- Reference images by digest in deploy manifests.
- Sign artifacts and attach provenance where the platform supports it (Sigstore cosign, GitHub artifact attestations, SLSA build provenance); verify at deploy.
- Base images: minimal (distroless/alpine/slim), pinned by digest, rebuilt on schedule to pick up patches, scanned on build.

## Part 5 - Release checklist

- [ ] Full-history secret scan clean (or every finding rotated)
- [ ] SCA: no unaccepted high/critical; accepted ones have owner + expiry
- [ ] SBOM generated and stored with the artifact
- [ ] Container/IaC scan triaged
- [ ] All CI actions pinned by SHA; workflow permissions minimal
- [ ] Artifact built by CI from a protected branch; deploy references a digest
- [ ] Secrets for this release in the manager; rotation owner known
