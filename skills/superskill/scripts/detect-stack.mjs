#!/usr/bin/env node
// superskill: read-only, stack-agnostic project detector (frontend + backend + infra). No dependencies.
// Usage: node detect-stack.mjs [projectDir] [--json]
// Looks at the root and common monorepo folders (apps/*, packages/*, services/*, frontend, backend, ...).

import fs from "node:fs"
import path from "node:path"

const argv = process.argv.slice(2)
const asJson = argv.includes("--json")
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("Usage: node detect-stack.mjs [projectDir] [--json]")
  process.exit(0)
}
const root = path.resolve(argv.find((a) => !a.startsWith("-")) ?? process.cwd())
if (!fs.existsSync(root)) {
  console.error(`superskill: no such directory ${root}`)
  process.exit(1)
}

const read = (p) => { try { return fs.readFileSync(p, "utf8") } catch { return "" } }
const readJson = (p) => { try { return JSON.parse(read(p)) } catch { return null } }
const isDir = (p) => { try { return fs.statSync(p).isDirectory() } catch { return false } }
const ls = (d) => { try { return fs.readdirSync(d) } catch { return [] } }
const SKIP = new Set(["node_modules", ".git", "dist", "build", ".next", "target", "vendor", ".venv", "venv", "__pycache__", ".superskill", "coverage"])

// Candidate project dirs: root + monorepo children
const candidates = [root]
for (const group of ["apps", "packages", "services", "libs", "cmd"]) {
  for (const c of ls(path.join(root, group))) if (isDir(path.join(root, group, c)) && !SKIP.has(c)) candidates.push(path.join(root, group, c))
}
for (const c of ["frontend", "backend", "web", "api", "server", "client", "app", "site", "worker"]) {
  if (isDir(path.join(root, c))) candidates.push(path.join(root, c))
}

// --- per-directory detectors -----------------------------------------------------------
const NODE_FRAMEWORKS = [
  ["next", "Next.js", "frontend"], ["@remix-run/react", "Remix", "frontend"], ["react-router", "React Router", "frontend"],
  ["@tanstack/react-start", "TanStack Start", "frontend"], ["astro", "Astro", "frontend"], ["nuxt", "Nuxt", "frontend"],
  ["@sveltejs/kit", "SvelteKit", "frontend"], ["vue", "Vue", "frontend"], ["svelte", "Svelte", "frontend"],
  ["solid-js", "Solid", "frontend"], ["@angular/core", "Angular", "frontend"], ["react", "React", "frontend"],
  ["expo", "Expo (React Native)", "mobile"], ["react-native", "React Native", "mobile"],
  ["@nestjs/core", "NestJS", "backend"], ["fastify", "Fastify", "backend"], ["hono", "Hono", "backend"],
  ["express", "Express", "backend"], ["koa", "Koa", "backend"], ["@trpc/server", "tRPC", "backend"],
  ["elysia", "Elysia", "backend"], ["@adonisjs/core", "AdonisJS", "backend"],
]
const NODE_DATA = [
  ["prisma", "Prisma"], ["@prisma/client", "Prisma"], ["drizzle-orm", "Drizzle"], ["typeorm", "TypeORM"],
  ["sequelize", "Sequelize"], ["mongoose", "Mongoose"], ["knex", "Knex"], ["kysely", "Kysely"], ["@mikro-orm/core", "MikroORM"],
]
const NODE_DB = [
  ["pg", "PostgreSQL"], ["postgres", "PostgreSQL"], ["@neondatabase/serverless", "PostgreSQL (Neon)"], ["mysql2", "MySQL"],
  ["mongodb", "MongoDB"], ["redis", "Redis"], ["ioredis", "Redis"], ["better-sqlite3", "SQLite"], ["@libsql/client", "SQLite (libSQL)"],
  ["@supabase/supabase-js", "Supabase"], ["firebase", "Firebase"], ["firebase-admin", "Firebase"], ["convex", "Convex"],
]
const NODE_TEST = [["vitest", "Vitest"], ["jest", "Jest"], ["@playwright/test", "Playwright"], ["cypress", "Cypress"], ["@testing-library/react", "Testing Library"], ["storybook", "Storybook"], ["msw", "MSW"]]
const NODE_API = [["zod", "Zod"], ["valibot", "Valibot"], ["openapi-typescript", "openapi-typescript"], ["@hey-api/openapi-ts", "Hey API"], ["orval", "Orval"], ["@stoplight/prism-cli", "Prism"], ["graphql", "GraphQL"]]

function detectDir(dir) {
  const r = { dir: path.relative(root, dir) || ".", languages: [], frameworks: [], data: [], databases: [], testing: [], api: [], packageManager: null, roles: new Set() }
  const add = (key, v) => { if (v && !r[key].includes(v)) r[key].push(v) }
  const has = (f) => fs.existsSync(path.join(dir, f))

  // Node / TypeScript
  const pkg = readJson(path.join(dir, "package.json"))
  if (pkg) {
    const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies }
    const d = (n) => Object.prototype.hasOwnProperty.call(deps, n)
    add("languages", has("tsconfig.json") || d("typescript") ? "TypeScript" : "JavaScript")
    let fe = false
    for (const [n, label, role] of NODE_FRAMEWORKS) if (d(n)) {
      if (role === "frontend" && label === "React" && fe) continue
      if (role === "frontend") fe = true
      add("frameworks", label); r.roles.add(role)
    }
    for (const [n, label] of NODE_DATA) if (d(n)) add("data", label)
    for (const [n, label] of NODE_DB) if (d(n)) add("databases", label)
    for (const [n, label] of NODE_TEST) if (d(n) || Object.keys(deps).some((k) => k.startsWith(`@${n}/`))) add("testing", label)
    for (const [n, label] of NODE_API) if (d(n)) add("api", label)
    if (d("tailwindcss")) add("frameworks", "Tailwind CSS")
    if (fs.existsSync(path.join(dir, "components.json"))) add("frameworks", "shadcn/ui")
    const pm = pkg.packageManager ? String(pkg.packageManager).split("@")[0] : null
    r.packageManager = pm || (has("pnpm-lock.yaml") ? "pnpm" : has("bun.lock") || has("bun.lockb") ? "bun" : has("yarn.lock") ? "yarn" : has("package-lock.json") ? "npm" : null)
  }
  if (has("deno.json") || has("deno.jsonc")) { add("languages", "TypeScript (Deno)"); r.roles.add("backend") }

  // Go
  const gomod = read(path.join(dir, "go.mod"))
  if (gomod) {
    add("languages", `Go${gomod.match(/^go (\S+)/m) ? ` ${gomod.match(/^go (\S+)/m)[1]}` : ""}`)
    r.roles.add("backend")
    for (const [m, label] of [["gin-gonic/gin", "Gin"], ["labstack/echo", "Echo"], ["go-chi/chi", "chi"], ["gofiber/fiber", "Fiber"], ["connectrpc.com/connect", "Connect RPC"], ["google.golang.org/grpc", "gRPC"]]) if (gomod.includes(m)) add("frameworks", label)
    for (const [m, label] of [["gorm.io/gorm", "GORM"], ["entgo.io/ent", "ent"], ["jmoiron/sqlx", "sqlx"], ["jackc/pgx", "pgx"], ["pressly/goose", "goose"], ["golang-migrate/migrate", "golang-migrate"]]) if (gomod.includes(m)) add("data", label)
    if (has("sqlc.yaml") || has("sqlc.yml") || has("sqlc.json")) add("data", "sqlc")
    add("testing", "go test")
  }

  // Python
  const py = ["pyproject.toml", "requirements.txt", "Pipfile", "setup.py", "setup.cfg"].map((f) => read(path.join(dir, f))).join("\n").toLowerCase()
  if (py.trim()) {
    add("languages", "Python")
    for (const [m, label, role] of [["django", "Django", "backend"], ["fastapi", "FastAPI", "backend"], ["flask", "Flask", "backend"], ["litestar", "Litestar", "backend"], ["starlette", "Starlette", "backend"], ["streamlit", "Streamlit", "frontend"]]) if (py.includes(m)) { add("frameworks", label); r.roles.add(role) }
    for (const [m, label] of [["sqlalchemy", "SQLAlchemy"], ["alembic", "Alembic"], ["sqlmodel", "SQLModel"], ["tortoise-orm", "Tortoise ORM"], ["psycopg", "psycopg"], ["pydantic", "Pydantic"]]) if (py.includes(m)) add("data", label)
    for (const [m, label] of [["pytest", "pytest"], ["hypothesis", "Hypothesis"]]) if (py.includes(m)) add("testing", label)
    if (py.includes("celery")) add("frameworks", "Celery")
    r.packageManager ??= has("uv.lock") ? "uv" : has("poetry.lock") ? "poetry" : has("Pipfile") ? "pipenv" : "pip"
    if (!r.roles.size) r.roles.add("backend")
  }

  // Rust
  const cargo = read(path.join(dir, "Cargo.toml"))
  if (cargo) {
    add("languages", "Rust"); r.roles.add("backend")
    for (const [m, label] of [["axum", "Axum"], ["actix-web", "Actix Web"], ["rocket", "Rocket"], ["tonic", "tonic (gRPC)"], ["leptos", "Leptos"], ["tauri", "Tauri"]]) if (new RegExp(`^${m}\\s*=`, "m").test(cargo)) add("frameworks", label)
    for (const [m, label] of [["sqlx", "SQLx"], ["diesel", "Diesel"], ["sea-orm", "SeaORM"]]) if (new RegExp(`^${m}\\s*=`, "m").test(cargo)) add("data", label)
    add("testing", "cargo test")
  }

  // JVM
  const jvm = ["pom.xml", "build.gradle", "build.gradle.kts"].map((f) => read(path.join(dir, f))).join("\n")
  if (jvm.trim()) {
    add("languages", has("build.gradle.kts") || /kotlin/i.test(jvm) ? "Kotlin/Java" : "Java"); r.roles.add("backend")
    for (const [m, label] of [["spring-boot", "Spring Boot"], ["io.quarkus", "Quarkus"], ["io.micronaut", "Micronaut"], ["io.ktor", "Ktor"]]) if (jvm.includes(m)) add("frameworks", label)
    for (const [m, label] of [["hibernate", "Hibernate/JPA"], ["spring-boot-starter-data-jpa", "Spring Data JPA"], ["flyway", "Flyway"], ["liquibase", "Liquibase"], ["jooq", "jOOQ"], ["exposed", "Exposed"]]) if (jvm.includes(m)) add("data", label)
    for (const [m, label] of [["junit", "JUnit"], ["testcontainers", "Testcontainers"]]) if (jvm.toLowerCase().includes(m)) add("testing", label)
  }

  // Elixir, Ruby, PHP, .NET
  const mix = read(path.join(dir, "mix.exs"))
  if (mix) { add("languages", "Elixir"); r.roles.add("backend"); if (mix.includes(":phoenix")) add("frameworks", "Phoenix"); if (mix.includes(":ecto")) add("data", "Ecto"); add("testing", "ExUnit") }
  const gem = read(path.join(dir, "Gemfile"))
  if (gem) { add("languages", "Ruby"); r.roles.add("backend"); if (/gem ["']rails["']/.test(gem)) { add("frameworks", "Rails"); add("data", "Active Record") }; if (gem.includes("rspec")) add("testing", "RSpec") }
  const composer = readJson(path.join(dir, "composer.json"))
  if (composer) { add("languages", "PHP"); r.roles.add("backend"); const req = { ...composer.require }; if (req["laravel/framework"]) add("frameworks", "Laravel"); if (req["symfony/framework-bundle"]) add("frameworks", "Symfony") }
  if (ls(dir).some((f) => f.endsWith(".csproj") || f.endsWith(".sln"))) { add("languages", "C#/.NET"); r.roles.add("backend") }

  // Prisma schema provider
  const prismaSchema = read(path.join(dir, "prisma", "schema.prisma")) || read(path.join(dir, "schema.prisma"))
  const prov = prismaSchema.match(/provider\s*=\s*"(postgresql|mysql|sqlite|mongodb|sqlserver|cockroachdb)"/)
  if (prov) add("databases", { postgresql: "PostgreSQL", mysql: "MySQL", sqlite: "SQLite", mongodb: "MongoDB", sqlserver: "SQL Server", cockroachdb: "CockroachDB" }[prov[1]])

  r.roles = [...r.roles]
  return r.languages.length ? r : null
}

// --- repo-wide detectors -------------------------------------------------------------
function findFiles(dir, test, depth = 3, out = []) {
  if (depth < 0) return out
  for (const f of ls(dir)) {
    if (SKIP.has(f)) continue
    const p = path.join(dir, f)
    if (isDir(p)) findFiles(p, test, depth - 1, out)
    else if (test(f, p)) out.push(path.relative(root, p))
  }
  return out
}
const at = (...p) => fs.existsSync(path.join(root, ...p))

let projects = [...new Map(candidates.map((d) => [d, detectDir(d)])).values()].filter(Boolean)
// A monorepo root with only a language and no frameworks/data is tooling, not a project.
if (projects.length > 1) projects = projects.filter((p) => p.dir !== "." || p.frameworks.length || p.data.length)

const compose = ["docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml"].map((f) => read(path.join(root, f))).join("\n")
const composeDbs = []
for (const [re, label] of [[/image:\s*["']?(postgres|postgis|pgvector)/i, "PostgreSQL"], [/image:\s*["']?(mysql|mariadb)/i, "MySQL/MariaDB"], [/image:\s*["']?mongo/i, "MongoDB"], [/image:\s*["']?(redis|valkey)/i, "Redis/Valkey"], [/image:\s*["']?(rabbitmq)/i, "RabbitMQ"], [/image:\s*["']?(.*kafka|redpanda)/i, "Kafka/Redpanda"], [/image:\s*["']?(elasticsearch|opensearch)/i, "Search (Elastic/OpenSearch)"], [/image:\s*["']?(minio)/i, "MinIO (S3)"]]) if (re.test(compose)) composeDbs.push(label)

const infra = []
if (findFiles(root, (f) => f === "Dockerfile" || f.endsWith(".Dockerfile"), 2).length) infra.push("Docker")
if (compose.trim()) infra.push("Docker Compose")
if (findFiles(root, (f) => f.endsWith(".tf"), 3).length) infra.push("Terraform")
if (at("k8s") || at("kubernetes") || at("helm") || at("charts") || findFiles(root, (f) => f === "Chart.yaml" || f === "kustomization.yaml", 3).length) infra.push("Kubernetes/Helm")
for (const [f, label] of [["fly.toml", "Fly.io"], ["vercel.json", "Vercel"], ["netlify.toml", "Netlify"], ["render.yaml", "Render"], ["railway.json", "Railway"], ["wrangler.toml", "Cloudflare Workers"], ["wrangler.jsonc", "Cloudflare Workers"], ["serverless.yml", "Serverless Framework"], ["app.yaml", "Google App Engine"], ["Procfile", "Procfile (Heroku-style)"], ["sst.config.ts", "SST"], ["amplify.yml", "AWS Amplify"], ["firebase.json", "Firebase"], ["supabase/config.toml", "Supabase"]]) if (at(f)) infra.push(label)

const ci = []
const wf = ls(path.join(root, ".github", "workflows")).filter((f) => /\.ya?ml$/.test(f))
if (wf.length) ci.push(`GitHub Actions (${wf.join(", ")})`)
for (const [f, label] of [[".gitlab-ci.yml", "GitLab CI"], [".circleci", "CircleCI"], ["azure-pipelines.yml", "Azure Pipelines"], ["Jenkinsfile", "Jenkins"], ["bitbucket-pipelines.yml", "Bitbucket Pipelines"], [".buildkite", "Buildkite"]]) if (at(f)) ci.push(label)

const contracts = findFiles(root, (f, p) => /^(openapi|swagger)[\w.-]*\.(ya?ml|json)$/i.test(f) || /\.openapi\.(ya?ml|json)$/i.test(f) || /\.proto$/.test(f) || /^asyncapi[\w.-]*\.(ya?ml|json)$/i.test(f) || f.endsWith(".graphql"), 4)
const monorepo = at("pnpm-workspace.yaml") ? "pnpm workspaces" : at("turbo.json") ? "Turborepo" : at("nx.json") ? "Nx" : at("lerna.json") ? "Lerna" : at("go.work") ? "Go workspace" : (readJson(path.join(root, "package.json"))?.workspaces ? "npm/yarn workspaces" : null)

const workspaceCfg = readJson(path.join(root, ".superskill", "config.json"))
const docsDir = workspaceCfg?.docsDir ?? "docs/superskill"
const superskill = {
  workspace: at(docsDir) ? docsDir : null,
  workOrders: ls(path.join(root, docsDir, "work-orders")).filter((f) => /^WO-\d+.*\.md$/.test(f)).length,
  agentsFiles: ["CLAUDE.md", "AGENTS.md", ".cursorrules", ".github/copilot-instructions.md"].filter((f) => at(f)),
}

const all = (k) => [...new Set(projects.flatMap((p) => p[k]))]
const roles = all("roles")
const databases = [...new Set([...all("databases"), ...composeDbs])]

// --- recommendations -----------------------------------------------------------------
const rec = []
if (!projects.length) rec.push("No code yet: greenfield. Pick a stack with playbooks/backend/stack-selection.md and record it in an ADR.")
if (superskill.agentsFiles.length) rec.push(`Read ${superskill.agentsFiles.join(", ")} first - the project's own rules beat superskill defaults.`)
if (!superskill.workspace) rec.push("No superskill workspace: run scripts/init.mjs before writing a PRD or work orders.")
if (roles.includes("frontend") && roles.includes("backend") && !contracts.length) rec.push("Frontend and backend but no API contract file: write contracts/<slug>.openapi.yaml before parallel work (playbooks/backend/api-design.md).")
if (all("frameworks").some((f) => ["Next.js", "React", "Remix", "React Router", "TanStack Start", "Astro", "Vite"].includes(f))) rec.push("React UI detected: also run playbooks/frontend/ui-taste/scripts/detect-stack.mjs for UI library details.")
if (projects.length && !all("testing").length) rec.push("No test runner detected: set one up before the first work order (playbooks/engineering/tdd.md).")
if (projects.length && !ci.length) rec.push("No CI detected: add a pipeline that runs tests, lint and type checks (playbooks/backend/operations.md).")
if (all("data").length && !databases.length) rec.push("ORM found but no database engine identified: confirm it and record it in an ADR.")

const report = {
  root, monorepo, roles, projects, databases, infra, ci, contracts,
  superskill, recommendations: rec,
}

if (asJson) {
  console.log(JSON.stringify(report, null, 2))
} else {
  const j = (a) => (a && a.length ? a.join(", ") : "-")
  console.log(`superskill stack report - ${root}`)
  if (monorepo) console.log(`monorepo:   ${monorepo}`)
  console.log(`roles:      ${j(roles)}`)
  for (const p of projects) {
    console.log(`\n[${p.dir}]  ${j(p.languages)}${p.packageManager ? `  (${p.packageManager})` : ""}`)
    console.log(`  frameworks: ${j(p.frameworks)}`)
    console.log(`  data/ORM:   ${j(p.data)}`)
    console.log(`  testing:    ${j(p.testing)}`)
    if (p.api.length) console.log(`  api tools:  ${j(p.api)}`)
  }
  console.log(`\ndatabases:  ${j(databases)}`)
  console.log(`infra:      ${j(infra)}`)
  console.log(`ci:         ${j(ci)}`)
  console.log(`contracts:  ${j(contracts)}`)
  console.log(`workspace:  ${superskill.workspace ? `${superskill.workspace} (${superskill.workOrders} work orders)` : "-"}`)
  if (rec.length) {
    console.log("\nrecommendations:")
    for (const r of rec) console.log(`  - ${r}`)
  }
}
