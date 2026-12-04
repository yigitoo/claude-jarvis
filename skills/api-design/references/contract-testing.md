# Contract Testing and Linting

The spec is only the source of truth if CI enforces it. Four layers, cheapest first:

| Layer | Catches | Tool examples | When |
|---|---|---|---|
| Lint | Missing operationIds, examples, problem types, unbounded lists | Spectral, Redocly CLI | Every PR touching the spec |
| Breaking-change diff | Removed fields, new required inputs, changed types | oasdiff | Every PR touching the spec |
| Provider response validation | Server returns fields/status codes not in the spec | Validator middleware in test mode, schema assertions | Every PR (integration tests) |
| Schema-driven fuzzing | 5xx on malformed input, spec violations under edge cases | Schemathesis | Per release against staging |
| Consumer checks | FE drift from the contract | Generated client types, e2e against real backend, Pact for many consumers | Every PR (types), per release (e2e) |

Rules:
- A spec change and the code change that implements it land in the same PR, and CI runs all layers on it.
- An oasdiff "breaking" result fails CI unless the PR links a PM decision and a version plan (`api-design` SKILL.md change control).
- Response validation runs in tests only (not in production request paths) unless you deliberately accept the latency.
- Fuzzing targets staging with synthetic data and a dedicated test tenant - never production.

## 1. Spectral ruleset

```yaml
# .spectral.yaml
extends: ["spectral:oas"]
rules:
  operation-operationId: error
  operation-tags: warn
  oas3-valid-media-example: error
  error-responses-are-problem-json:
    description: 4xx/5xx responses use application/problem+json
    given: "$.paths[*][*].responses[?(@property >= '400')].content"
    then: { field: "application/problem+json", function: truthy }
    severity: error
  list-has-limit:
    description: GET collection endpoints declare a limit parameter
    given: "$.paths[?(!@property.match(/\\}$/))].get"
    then: { field: parameters, function: truthy }
    severity: warn
```

## 2. CI wiring

```yaml
# .github/workflows/contract.yml (excerpt; pin actions by SHA in real use)
jobs:
  contract:
    runs-on: ubuntu-latest
    permissions: { contents: read }
    steps:
      - uses: actions/checkout@<sha>
        with: { fetch-depth: 0 }
      - run: npx @stoplight/spectral-cli lint docs/superskill/contracts/*.openapi.yaml --fail-severity=error
      - name: Breaking-change check against main
        run: |
          git show origin/main:docs/superskill/contracts/billing.openapi.yaml > /tmp/base.yaml
          docker run --rm -v /tmp:/base -v "$PWD":/head tufin/oasdiff breaking /base/base.yaml /head/docs/superskill/contracts/billing.openapi.yaml --fail-on ERR
      - run: npm test -- --project contract     # response validation against the spec
  fuzz:
    needs: contract
    runs-on: ubuntu-latest
    steps:
      - run: pipx run schemathesis run docs/superskill/contracts/billing.openapi.yaml --url "$STAGING_URL" --checks all
```

Check current CLI flags of oasdiff and Schemathesis before pinning; both evolve.

## 3. Response validation in tests

```ts
import OpenAPIResponseValidator from "openapi-response-validator"; // or ajv + a spec loader
import spec from "../docs/superskill/contracts/billing.openapi.json";

export function expectMatchesSpec(path: string, method: string, res: { status: number; body: unknown }) {
  const op = spec.paths[path][method];
  const v = new OpenAPIResponseValidator({ responses: op.responses, components: spec.components });
  const errors = v.validateResponse(res.status, res.body);
  expect(errors).toBeUndefined();
}
```

Any library that validates against JSON Schema 2020-12 works; check it supports OpenAPI 3.1 before adopting.

## 4. Consumer-side checks

- Generate the FE client and types from the frozen spec in CI (e.g. openapi-typescript, orval, or the project's generator); a type error is a contract drift signal.
- MSW handlers in FE tests are typed from the same generated types, so mocks cannot drift silently.
- Before release, run e2e against the real backend in staging (`browser-qa`).
- With several independent consumers (mobile apps, partners), consumer-driven contracts (Pact) let each consumer publish the interactions it relies on and the provider verify them in CI.

## 5. Checklist

- [ ] Spectral (or Redocly) ruleset committed; CI fails on errors
- [ ] oasdiff breaking-change gate against main
- [ ] Integration tests validate every documented response against the spec
- [ ] Schemathesis run per release against staging, findings triaged
- [ ] FE client generated from the spec in CI
