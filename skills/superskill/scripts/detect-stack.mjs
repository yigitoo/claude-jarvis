#!/usr/bin/env node
// superskill: read-only whole-project stack detector (frontend, backend, data, infra, CI, tests).
// Generalizes playbooks/frontend/ui-taste/scripts/detect-stack.mjs. Zero dependencies, Node >= 18.
// Heuristic: it reads manifests and config files; it never runs project code or writes anything.

import fs from "node:fs"
import path from "node:path"

const HELP = `superskill detect-stack - read-only project stack report

Usage:
  node detect-stack.mjs [--root <project root>] [--depth <n>] [--json]
  node detect-stack.mjs <project dir> [--json]

Detects, across the root and nested packages (monorepos):
  languages and frameworks  JS/TS (frontend + Node backends), Go, Python, Rust,
                            Java/Kotlin, Elixir, Ruby, PHP
  data                      ORMs / query builders / migrations, databases (from deps,
                            Prisma schema, docker compose images)
  infra                     Docker, compose services, deploy configs, IaC
  CI                        GitHub Actions, GitLab CI, CircleCI, others
  tests                     test frameworks per ecosystem
  tooling                   package manager, monorepo markers, TypeScript, Tailwind, shadcn
  workspace                 existing docs/superskill and .superskill, agent instruction files, API contracts

Options:
  --root <path>   Project root (default: current directory)
  --depth <n>     How deep to look for nested manifests (default: 3)
  --json          Machine-readable output
  -h, --help      Show this help

For UI-library detail (shadcn base, motion libraries) also run
playbooks/frontend/ui-taste/scripts/detect-stack.mjs.
`

function fail(msg) {
  console.error(`superskill detect-stack: ${msg}`)
  process.exit(2)
}

const opts = { root: null, depth: 3, json: false }
{
  const argv = process.argv.slice(2)
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const eq = a.indexOf("=")
    const key = a.startsWith("--") && eq > 0 ? a.slice(0, eq) : a
    const inline = a.startsWith("--") && eq > 0 ? a.slice(eq + 1) : undefined
    const value = () => {
      if (inline !== undefined) return inline
      const v = argv[++i]
      if (v === undefined || v.startsWith("--")) fail(`Missing value for ${key}`)
      return v
    }
    if (a === "-h" || a === "--help") { process.stdout.write(HELP); process.exit(0) }
    else if (key === "--root") opts.root = value()
    else if (key === "--depth") opts.depth = Number(value())
    else if (a === "--json") opts.json = true
    else if (!a.startsWith("--") && opts.root === null) opts.root = a
    else fail(`Unknown argument: ${a} (see --help)`)
  }
}
const root = path.resolve(opts.root ?? process.cwd())
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`Not a directory: ${root}`)
if (!Number.isInteger(opts.depth) || opts.depth < 0) fail("--depth must be a non-negative integer")

// ---------- helpers ----------

const read = (p) => { try { return fs.readFileSync(p, "utf8") } catch { return null } }
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")) } catch { return null } }
const exists = (...p) => fs.existsSync(path.join(...p))
const rel = (p) => path.relative(root, p).split(path.sep).join("/") || "."
const uniq = (arr) => [...new Set(arr.filter(Boolean))]
const major = (v) => { const m = v && String(v).match(/(\d+)/); return m ? Number(m[1]) : null }
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
// Name appears as a whole token (letters, digits, -, _, . , / are word chars for package names).
const hasToken = (text, name) => text != null && new RegExp(`(^|[^\\w./-])${escapeRe(name)}($|[^\\w./-])`, "im").test(text)

const SKIP = new Set(["node_modules", ".git", "dist", "build", "out", "target", "vendor", ".venv", "venv", "env", "__pycache__", ".next", ".nuxt", ".svelte-kit", ".turbo", ".output", "coverage", ".cache", "deps", "_build", ".gradle", ".idea", ".vscode", "Pods", ".terraform", ".superskill", ".pytest_cache", ".mypy_cache", "tmp", ".tox", "bin", "obj"])
const MANIFESTS = new Set(["package.json", "go.mod", "pyproject.toml", "requirements.txt", "Pipfile", "setup.py", "Cargo.toml", "pom.xml", "build.gradle", "build.gradle.kts", "mix.exs", "Gemfile", "composer.json"])

// Walk once, collecting interesting files (bounded).
const found = [] // absolute paths of files
let budget = 30000
function walk(dir, depth) {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of entries) {
    if (--budget < 0) return
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (SKIP.has(e.name) || (e.name.startsWith(".") && ![".github", ".circleci", ".buildkite", ".gitlab", ".claude", ".devcontainer"].includes(e.name))) continue
      if (depth < opts.depth) walk(p, depth + 1)
      else if (e.name === "workflows" || dir.endsWith(".github")) walk(p, depth + 1)
    } else if (e.isFile()) found.push(p)
  }
}
walk(root, 0)
const byName = (re) => found.filter((p) => re.test(path.basename(p)))

// ---------- per-manifest detection ----------

const packages = [] // { dir, ecosystem, manifest, name, frameworks, backend, frontend, data, tests, notes }

function addPackage(pkg) {
  pkg.frameworks = uniq(pkg.frameworks ?? [])
  pkg.data = uniq(pkg.data ?? [])
  pkg.tests = uniq(pkg.tests ?? [])
  packages.push(pkg)
}

const pick = (text, table, { substring = false } = {}) =>
  Object.entries(table).filter(([needle]) => (substring ? (text ?? "").includes(needle) : hasToken(text, needle))).map(([, label]) => label)

// JS / TS
for (const p of byName(/^package\.json$/)) {
  const pkg = readJson(p)
  if (!pkg) continue
  const dir = path.dirname(p)
  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}), ...(pkg.peerDependencies ?? {}), ...(pkg.optionalDependencies ?? {}) }
  const has = (n) => Object.prototype.hasOwnProperty.call(deps, n)
  const hasPrefix = (pre) => Object.keys(deps).some((k) => k.startsWith(pre))
  const ver = (n) => (has(n) ? String(deps[n]) : null)
  const frontend = []
  const backend = []
  if (has("next")) {
    const appDir = exists(dir, "app") || exists(dir, "src", "app")
    const pagesDir = exists(dir, "pages") || exists(dir, "src", "pages")
    frontend.push(`Next.js ${major(ver("next")) ?? ""} (${appDir ? "app router" : pagesDir ? "pages router" : "router unknown"})`.replace("  ", " "))
    const apiRoutes = ["app/api", "src/app/api", "pages/api", "src/pages/api"].filter((d) => exists(dir, d))
    if (apiRoutes.length) backend.push(`Next.js route handlers (${apiRoutes.join(", ")})`)
  }
  if (has("@remix-run/react")) frontend.push("Remix")
  else if (has("react-router") && (exists(dir, "react-router.config.ts") || exists(dir, "react-router.config.js"))) frontend.push("React Router (framework mode)")
  if (has("@tanstack/react-start")) frontend.push("TanStack Start")
  if (has("astro")) frontend.push("Astro")
  if (has("nuxt")) frontend.push("Nuxt")
  if (has("@sveltejs/kit")) frontend.push("SvelteKit")
  else if (has("svelte")) frontend.push("Svelte")
  if (has("@angular/core")) frontend.push("Angular")
  if (has("solid-js")) frontend.push(has("@solidjs/start") ? "SolidStart" : "Solid")
  if (has("gatsby")) frontend.push("Gatsby")
  if (has("expo")) frontend.push("Expo (React Native)")
  else if (has("react-native")) frontend.push("React Native")
  if (has("electron")) frontend.push("Electron")
  if (!frontend.length && has("vue")) frontend.push("Vue")
  if (!frontend.length && has("react")) frontend.push(has("vite") ? "React + Vite" : "React")
  if (!frontend.length && has("vite")) frontend.push("Vite")
  const be = { express: "Express", fastify: "Fastify", hono: "Hono", "@nestjs/core": "NestJS", koa: "Koa", elysia: "Elysia", "@hapi/hapi": "hapi", "@adonisjs/core": "AdonisJS", "@trpc/server": "tRPC", "@apollo/server": "Apollo Server", "graphql-yoga": "GraphQL Yoga", "socket.io": "Socket.IO", "@modelcontextprotocol/sdk": "MCP SDK" }
  for (const [n, label] of Object.entries(be)) if (has(n)) backend.push(label)
  const dataMap = { prisma: "Prisma", "@prisma/client": "Prisma", "drizzle-orm": "Drizzle", typeorm: "TypeORM", sequelize: "Sequelize", mongoose: "Mongoose", kysely: "Kysely", knex: "Knex", "@mikro-orm/core": "MikroORM", pg: "PostgreSQL driver (pg)", postgres: "PostgreSQL driver (postgres.js)", mysql2: "MySQL driver", "better-sqlite3": "SQLite", "@libsql/client": "libSQL/Turso", mongodb: "MongoDB driver", redis: "Redis", ioredis: "Redis", "@supabase/supabase-js": "Supabase", firebase: "Firebase", "firebase-admin": "Firebase", "@neondatabase/serverless": "Neon", "@planetscale/database": "PlanetScale", "@upstash/redis": "Upstash Redis", bullmq: "BullMQ (queue)" }
  const data = Object.entries(dataMap).filter(([n]) => has(n)).map(([, l]) => l)
  const testMap = { vitest: "Vitest", jest: "Jest", mocha: "Mocha", ava: "AVA", "@playwright/test": "Playwright", cypress: "Cypress", "@testing-library/react": "Testing Library", "@testing-library/vue": "Testing Library", "@testing-library/svelte": "Testing Library", storybook: "Storybook", supertest: "supertest", msw: "MSW (API mocking)" }
  const tests = Object.entries(testMap).filter(([n]) => has(n)).map(([, l]) => l)
  if (!tests.includes("Storybook") && hasPrefix("@storybook/")) tests.push("Storybook")
  const testScript = Object.entries(pkg.scripts ?? {}).filter(([k]) => /^test/.test(k)).map(([, v]) => String(v)).join(" ; ")
  if (/node\s+--test/.test(testScript)) tests.push("node:test")
  if (/\bbun\s+test\b/.test(testScript)) tests.push("bun test")
  if (/\bdeno\s+test\b/.test(testScript)) tests.push("deno test")
  const notes = []
  if (has("typescript") || exists(dir, "tsconfig.json")) notes.push("TypeScript")
  if (has("tailwindcss")) notes.push(`Tailwind ${major(ver("tailwindcss")) ? `v${major(ver("tailwindcss"))}` : ""}`.trim())
  if (exists(dir, "components.json")) notes.push("shadcn (components.json)")
  if (has("@biomejs/biome")) notes.push("Biome")
  else if (has("eslint")) notes.push("ESLint")
  if (has("prettier")) notes.push("Prettier")
  if (has("zod")) notes.push("Zod")
  if (hasPrefix("@opentelemetry/")) notes.push("OpenTelemetry")
  if (has("@sentry/node") || hasPrefix("@sentry/")) notes.push("Sentry")
  addPackage({ dir: rel(dir), ecosystem: "javascript", manifest: rel(p), name: pkg.name ?? null, frontend, backend, frameworks: [...frontend, ...backend], data, tests, notes, workspaces: pkg.workspaces ?? null, scripts: Object.keys(pkg.scripts ?? {}), packageManagerField: pkg.packageManager ?? null, engines: pkg.engines?.node ?? null })
}

// Go
for (const p of byName(/^go\.mod$/)) {
  const t = read(p) ?? ""
  const backend = pick(t, { "github.com/gin-gonic/gin": "Gin", "github.com/labstack/echo/v4": "Echo", "github.com/labstack/echo": "Echo", "github.com/go-chi/chi/v5": "chi", "github.com/go-chi/chi": "chi", "github.com/gofiber/fiber/v2": "Fiber", "github.com/gofiber/fiber/v3": "Fiber", "github.com/gorilla/mux": "gorilla/mux", "connectrpc.com/connect": "Connect RPC", "google.golang.org/grpc": "gRPC", "github.com/99designs/gqlgen": "gqlgen" })
  const data = pick(t, { "gorm.io/gorm": "GORM", "entgo.io/ent": "Ent", "github.com/jackc/pgx/v5": "pgx (PostgreSQL)", "github.com/jackc/pgx/v4": "pgx (PostgreSQL)", "github.com/jmoiron/sqlx": "sqlx", "github.com/uptrace/bun": "Bun ORM", "github.com/go-sql-driver/mysql": "MySQL driver", "github.com/mattn/go-sqlite3": "SQLite", "modernc.org/sqlite": "SQLite", "go.mongodb.org/mongo-driver": "MongoDB driver", "github.com/redis/go-redis/v9": "Redis", "github.com/golang-migrate/migrate/v4": "golang-migrate", "github.com/pressly/goose/v3": "goose (migrations)" })
  const dir = path.dirname(p)
  if (exists(dir, "sqlc.yaml") || exists(dir, "sqlc.yml") || exists(dir, "sqlc.json")) data.push("sqlc")
  const tests = ["go test", ...pick(t, { "github.com/stretchr/testify": "testify", "github.com/onsi/ginkgo/v2": "Ginkgo", "github.com/testcontainers/testcontainers-go": "Testcontainers" })]
  addPackage({ dir: rel(dir), ecosystem: "go", manifest: rel(p), name: t.match(/^module\s+(\S+)/m)?.[1] ?? null, backend, frameworks: backend, data, tests, notes: [t.match(/^go\s+(\S+)/m)?.[1] ? `go ${t.match(/^go\s+(\S+)/m)[1]}` : null].filter(Boolean) })
}

// Python (one entry per directory, merging pyproject/requirements/Pipfile/setup.py)
{
  const dirs = new Map()
  for (const p of byName(/^(pyproject\.toml|requirements(-[\w.-]+)?\.txt|Pipfile|setup\.py)$/)) {
    const d = path.dirname(p)
    if (!dirs.has(d)) dirs.set(d, [])
    dirs.get(d).push(p)
  }
  for (const [dir, files] of dirs) {
    const t = files.map((f) => read(f) ?? "").join("\n").toLowerCase()
    const backend = pick(t, { django: "Django", djangorestframework: "Django REST framework", fastapi: "FastAPI", flask: "Flask", starlette: "Starlette", litestar: "Litestar", aiohttp: "aiohttp", sanic: "Sanic", "strawberry-graphql": "Strawberry GraphQL", celery: "Celery (queue)", streamlit: "Streamlit", gradio: "Gradio" })
    const data = pick(t, { sqlalchemy: "SQLAlchemy", sqlmodel: "SQLModel", alembic: "Alembic (migrations)", "tortoise-orm": "Tortoise ORM", peewee: "Peewee", "psycopg2-binary": "PostgreSQL driver", psycopg2: "PostgreSQL driver", psycopg: "PostgreSQL driver", asyncpg: "PostgreSQL driver (asyncpg)", pymongo: "MongoDB driver", motor: "MongoDB driver", redis: "Redis", pydantic: "Pydantic" })
    if (backend.includes("Django")) data.push("Django ORM")
    const tests = pick(t, { pytest: "pytest", hypothesis: "Hypothesis", tox: "tox", nox: "nox", playwright: "Playwright" })
    if (!tests.length && (exists(dir, "tests") || exists(dir, "test"))) tests.push("unittest (tests/ folder)")
    const pm = exists(dir, "uv.lock") ? "uv" : exists(dir, "poetry.lock") || /\[tool\.poetry\]/.test(t) ? "poetry" : exists(dir, "pdm.lock") ? "pdm" : exists(dir, "Pipfile") ? "pipenv" : "pip"
    const notes = [`package manager: ${pm}`]
    if (/\[tool\.ruff/.test(t) || hasToken(t, "ruff")) notes.push("Ruff")
    if (/\[tool\.mypy/.test(t) || hasToken(t, "mypy")) notes.push("mypy")
    addPackage({ dir: rel(dir), ecosystem: "python", manifest: files.map(rel).join(", "), name: t.match(/^name\s*=\s*["']([^"']+)/m)?.[1] ?? null, backend, frameworks: backend, data, tests, notes })
  }
}

// Rust
for (const p of byName(/^Cargo\.toml$/)) {
  const t = read(p) ?? ""
  const backend = pick(t, { axum: "Axum", "actix-web": "Actix Web", rocket: "Rocket", warp: "warp", poem: "Poem", tonic: "tonic (gRPC)", "async-graphql": "async-graphql", tauri: "Tauri", leptos: "Leptos", dioxus: "Dioxus" })
  const data = pick(t, { diesel: "Diesel", sqlx: "SQLx", "sea-orm": "SeaORM", rusqlite: "SQLite", "tokio-postgres": "PostgreSQL driver", mongodb: "MongoDB driver", redis: "Redis" })
  const notes = []
  if (/^\s*\[workspace\]/m.test(t)) notes.push("Cargo workspace")
  if (hasToken(t, "tokio")) notes.push("tokio")
  addPackage({ dir: rel(path.dirname(p)), ecosystem: "rust", manifest: rel(p), name: t.match(/^\s*name\s*=\s*"([^"]+)"/m)?.[1] ?? null, backend, frameworks: backend, data, tests: ["cargo test"], notes })
}

// Java / Kotlin (Maven + Gradle)
for (const p of byName(/^(pom\.xml|build\.gradle(\.kts)?)$/)) {
  const t = read(p) ?? ""
  const dir = path.dirname(p)
  const backend = pick(t, { "spring-boot": "Spring Boot", "org.springframework.boot": "Spring Boot", "spring-boot-starter-webflux": "Spring WebFlux", quarkus: "Quarkus", micronaut: "Micronaut", "io.ktor": "Ktor", "io.dropwizard": "Dropwizard", "io.javalin": "Javalin" }, { substring: true })
  const data = pick(t, { "spring-boot-starter-data-jpa": "Spring Data JPA", hibernate: "Hibernate", jooq: "jOOQ", "org.jetbrains.exposed": "Exposed", "flyway-core": "Flyway", flyway: "Flyway", liquibase: "Liquibase", "org.postgresql": "PostgreSQL driver", "mysql-connector": "MySQL driver", "spring-boot-starter-data-mongodb": "MongoDB", "spring-boot-starter-data-redis": "Redis" }, { substring: true })
  const tests = pick(t, { junit: "JUnit", "junit-jupiter": "JUnit 5", kotest: "Kotest", mockk: "MockK", mockito: "Mockito", testcontainers: "Testcontainers", "spring-boot-starter-test": "Spring Boot Test" }, { substring: true })
  const kotlin = p.endsWith(".kts") || /kotlin/i.test(t) || exists(dir, "src", "main", "kotlin")
  addPackage({ dir: rel(dir), ecosystem: kotlin ? "kotlin" : "java", manifest: rel(p), name: null, backend, frameworks: backend, data, tests, notes: [p.endsWith("pom.xml") ? "Maven" : "Gradle"] })
}

// Elixir
for (const p of byName(/^mix\.exs$/)) {
  const t = read(p) ?? ""
  const backend = pick(t, { ":phoenix": "Phoenix", ":phoenix_live_view": "Phoenix LiveView", ":absinthe": "Absinthe (GraphQL)", ":oban": "Oban (jobs)", ":plug_cowboy": "Plug/Cowboy" })
  const data = pick(t, { ":ecto_sql": "Ecto", ":ecto": "Ecto", ":postgrex": "PostgreSQL driver", ":myxql": "MySQL driver", ":redix": "Redis" })
  const notes = /apps_path/.test(t) ? ["umbrella project"] : []
  addPackage({ dir: rel(path.dirname(p)), ecosystem: "elixir", manifest: rel(p), name: t.match(/app:\s*:(\w+)/)?.[1] ?? null, backend, frameworks: backend, data, tests: ["ExUnit"], notes })
}

// Ruby
for (const p of byName(/^Gemfile$/)) {
  const t = read(p) ?? ""
  const gem = (n) => new RegExp(`^\\s*gem\\s+["']${escapeRe(n)}["']`, "m").test(t)
  const backend = [["rails", "Rails"], ["sinatra", "Sinatra"], ["hanami", "Hanami"], ["grape", "Grape"], ["sidekiq", "Sidekiq (jobs)"]].filter(([n]) => gem(n)).map(([, l]) => l)
  const data = [["rails", "Active Record"], ["activerecord", "Active Record"], ["sequel", "Sequel"], ["pg", "PostgreSQL driver"], ["mysql2", "MySQL driver"], ["sqlite3", "SQLite"], ["redis", "Redis"], ["mongoid", "Mongoid"]].filter(([n]) => gem(n)).map(([, l]) => l)
  const tests = [["rspec-rails", "RSpec"], ["rspec", "RSpec"], ["minitest", "Minitest"], ["capybara", "Capybara"], ["factory_bot_rails", "FactoryBot"]].filter(([n]) => gem(n)).map(([, l]) => l)
  if (backend.includes("Rails") && !tests.length) tests.push("Minitest (Rails default)")
  addPackage({ dir: rel(path.dirname(p)), ecosystem: "ruby", manifest: rel(p), name: null, backend, frameworks: backend, data, tests, notes: [] })
}

// PHP
for (const p of byName(/^composer\.json$/)) {
  const c = readJson(p)
  if (!c) continue
  const deps = { ...(c.require ?? {}), ...(c["require-dev"] ?? {}) }
  const has = (n) => Object.prototype.hasOwnProperty.call(deps, n)
  const backend = [["laravel/framework", "Laravel"], ["symfony/framework-bundle", "Symfony"], ["slim/slim", "Slim"]].filter(([n]) => has(n)).map(([, l]) => l)
  const data = [["doctrine/orm", "Doctrine"], ["laravel/framework", "Eloquent"]].filter(([n]) => has(n)).map(([, l]) => l)
  const tests = [["phpunit/phpunit", "PHPUnit"], ["pestphp/pest", "Pest"]].filter(([n]) => has(n)).map(([, l]) => l)
  addPackage({ dir: rel(path.dirname(p)), ecosystem: "php", manifest: rel(p), name: c.name ?? null, backend, frameworks: backend, data, tests, notes: [] })
}

// ---------- project-wide signals ----------

// Package manager (JS): root lockfiles / packageManager field.
let packageManager = null
{
  const rootPkg = readJson(path.join(root, "package.json"))
  const field = rootPkg?.packageManager ? String(rootPkg.packageManager).split("@")[0] : null
  if (field) packageManager = field
  else if (exists(root, "pnpm-lock.yaml")) packageManager = "pnpm"
  else if (exists(root, "bun.lock") || exists(root, "bun.lockb")) packageManager = "bun"
  else if (exists(root, "yarn.lock")) packageManager = "yarn"
  else if (exists(root, "package-lock.json") || exists(root, "package.json")) packageManager = "npm"
}

// Monorepo markers
const monorepo = []
{
  const rootPkg = readJson(path.join(root, "package.json"))
  if (rootPkg?.workspaces) monorepo.push("package.json workspaces")
  for (const [f, label] of [["pnpm-workspace.yaml", "pnpm workspace"], ["turbo.json", "Turborepo"], ["nx.json", "Nx"], ["lerna.json", "Lerna"], ["rush.json", "Rush"], ["go.work", "Go workspace"]]) if (exists(root, f)) monorepo.push(label)
  if (/^\s*\[workspace\]/m.test(read(path.join(root, "Cargo.toml")) ?? "")) monorepo.push("Cargo workspace")
  if (/apps_path/.test(read(path.join(root, "mix.exs")) ?? "")) monorepo.push("Elixir umbrella")
  if (packages.length > 1 && !monorepo.length) monorepo.push(`${packages.length} manifests (multi-package repo)`)
}

// Docker / compose / databases from compose images
const composeFiles = byName(/^(docker-)?compose(\.[\w-]+)?\.ya?ml$/)
const dockerfiles = byName(/^(Dockerfile(\.[\w-]+)?|[\w-]+\.Dockerfile|Containerfile)$/)
const composeServices = []
const IMAGE_DB = { postgres: "PostgreSQL", postgis: "PostgreSQL", pgvector: "PostgreSQL (pgvector)", mysql: "MySQL", mariadb: "MariaDB", mongo: "MongoDB", redis: "Redis", valkey: "Valkey", rabbitmq: "RabbitMQ", kafka: "Kafka", redpanda: "Redpanda", elasticsearch: "Elasticsearch", opensearch: "OpenSearch", minio: "MinIO (S3)", clickhouse: "ClickHouse", nats: "NATS", memcached: "Memcached", localstack: "LocalStack", mailhog: "MailHog", mailpit: "Mailpit", meilisearch: "Meilisearch", qdrant: "Qdrant", temporal: "Temporal" }
const databases = []
for (const f of composeFiles) {
  const t = read(f) ?? ""
  for (const m of t.matchAll(/^\s*image:\s*["']?([^\s"'#]+)/gm)) {
    composeServices.push(m[1])
    const base = m[1].split("/").pop().split(":")[0].toLowerCase()
    for (const [k, label] of Object.entries(IMAGE_DB)) if (base.includes(k)) databases.push(label)
  }
}
// Prisma schema provider
for (const f of byName(/\.prisma$/)) {
  const m = (read(f) ?? "").match(/datasource\s+\w+\s*\{[^}]*provider\s*=\s*"(\w+)"/s)
  if (m) databases.push({ postgresql: "PostgreSQL", mysql: "MySQL", sqlite: "SQLite", sqlserver: "SQL Server", mongodb: "MongoDB", cockroachdb: "CockroachDB" }[m[1]] ?? m[1])
}
// Drizzle config dialect
for (const f of byName(/^drizzle\.config\.(ts|js|mjs|cjs)$/)) {
  const m = (read(f) ?? "").match(/dialect\s*:\s*["'](\w+)["']/)
  if (m) databases.push({ postgresql: "PostgreSQL", mysql: "MySQL", sqlite: "SQLite", turso: "libSQL/Turso", singlestore: "SingleStore" }[m[1]] ?? m[1])
}
for (const pkg of packages) for (const d of pkg.data) {
  const m = d.match(/^(PostgreSQL|MySQL|SQLite|MongoDB|Redis)/)
  if (m) databases.push(m[1])
}

// CI
const ci = []
const ghWorkflows = found.filter((p) => /[\\/]\.github[\\/]workflows[\\/][^\\/]+\.ya?ml$/.test(p)).map(rel)
if (ghWorkflows.length) {
  const names = ghWorkflows.map((w) => path.basename(w))
  ci.push(`GitHub Actions (${names.length > 6 ? `${names.length} workflows: ${names.slice(0, 6).join(", ")}, ...` : names.join(", ")})`)
}
for (const [f, label] of [[".gitlab-ci.yml", "GitLab CI"], [".circleci/config.yml", "CircleCI"], ["azure-pipelines.yml", "Azure Pipelines"], ["Jenkinsfile", "Jenkins"], ["bitbucket-pipelines.yml", "Bitbucket Pipelines"], [".buildkite/pipeline.yml", "Buildkite"], [".travis.yml", "Travis CI"], ["cloudbuild.yaml", "Google Cloud Build"]]) if (exists(root, f)) ci.push(label)

// Deploy / IaC
const deploy = []
for (const [f, label] of [["vercel.json", "Vercel"], ["netlify.toml", "Netlify"], ["fly.toml", "Fly.io"], ["render.yaml", "Render"], ["railway.json", "Railway"], ["railway.toml", "Railway"], ["Procfile", "Procfile (Heroku-style)"], ["app.yaml", "Google App Engine"], ["serverless.yml", "Serverless Framework"], ["wrangler.toml", "Cloudflare Workers"], ["wrangler.jsonc", "Cloudflare Workers"], ["sst.config.ts", "SST"], ["amplify.yml", "AWS Amplify"], ["cdk.json", "AWS CDK"], ["Pulumi.yaml", "Pulumi"], ["skaffold.yaml", "Skaffold"], ["Tiltfile", "Tilt"]]) if (exists(root, f)) deploy.push(label)
if (byName(/\.tf$/).length) deploy.push("Terraform")
if (byName(/^Chart\.yaml$/).length) deploy.push("Helm")
if (["k8s", "kubernetes", "manifests", "deploy/k8s"].some((d) => exists(root, d))) deploy.push("Kubernetes manifests")

// Contracts / API specs
const contracts = found.filter((p) => /(openapi|swagger)[\w.-]*\.(ya?ml|json)$/i.test(path.basename(p)) || /\.proto$/.test(p) || /\.graphql$|schema\.gql$/.test(p) || /asyncapi[\w.-]*\.(ya?ml|json)$/i.test(path.basename(p))).map(rel)

// Workspace / agent files
const docsWs = path.join(root, "docs", "superskill")
const countMd = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => /\.(md|ya?ml)$/.test(f)).length : 0)
const workspace = {
  docs: fs.existsSync(docsWs) ? {
    path: "docs/superskill",
    brief: exists(docsWs, "brief.md"),
    prd: countMd(path.join(docsWs, "prd")),
    rfc: countMd(path.join(docsWs, "rfc")),
    adr: countMd(path.join(docsWs, "adr")),
    contracts: countMd(path.join(docsWs, "contracts")),
    workOrders: countMd(path.join(docsWs, "work-orders")),
    marketing: countMd(path.join(docsWs, "marketing")),
    releases: countMd(path.join(docsWs, "releases")),
  } : null,
  scratch: exists(root, ".superskill"),
  scratchIgnored: /^\/?\.superskill\/?$/m.test(read(path.join(root, ".gitignore")) ?? ""),
  agentFiles: ["CLAUDE.md", "AGENTS.md", "GEMINI.md", ".cursorrules", ".github/copilot-instructions.md", ".claude/settings.json"].filter((f) => exists(root, f)),
  adrElsewhere: ["docs/adr", "docs/decisions", "adr", "doc/adr"].filter((d) => exists(root, d)),
}

const languages = uniq(packages.map((p) => p.ecosystem === "javascript" ? (p.notes.includes("TypeScript") ? "TypeScript" : "JavaScript") : { go: "Go", python: "Python", rust: "Rust", java: "Java", kotlin: "Kotlin", elixir: "Elixir", ruby: "Ruby", php: "PHP" }[p.ecosystem]))
// A TS monorepo usually has a tooling-only root package.json; do not report it as a separate JS language.
if (languages.includes("TypeScript") && languages.includes("JavaScript")) languages.splice(languages.indexOf("JavaScript"), 1)
const frontend = uniq(packages.flatMap((p) => p.frontend ?? []))
const backend = uniq(packages.flatMap((p) => p.backend ?? []))
const data = uniq(packages.flatMap((p) => p.data))
const tests = uniq(packages.flatMap((p) => p.tests))

const result = {
  root,
  git: exists(root, ".git"),
  languages,
  frontend,
  backend,
  data: { libraries: data, databases: uniq(databases) },
  tests,
  packageManager,
  monorepo,
  docker: { dockerfiles: dockerfiles.map(rel), compose: composeFiles.map(rel), services: uniq(composeServices) },
  ci,
  githubWorkflows: ghWorkflows,
  deploy: uniq(deploy),
  contracts,
  envExample: [".env.example", ".env.sample", ".env.template"].filter((f) => exists(root, f)),
  workspace,
  packages,
  recommendations: [],
}

// ---------- recommendations ----------
const rec = (s) => result.recommendations.push(s)
if (!packages.length) rec("No known manifest found: greenfield project? Pick a stack with playbooks/backend/stack-selection.md (and frontend/frontend.md).")
if (!workspace.docs) rec("No docs/superskill workspace: run scripts/init.mjs (idempotent).")
else if (!workspace.scratchIgnored) rec(".superskill/ is not in .gitignore: run scripts/init.mjs to add it.")
if (packages.length && !tests.length) rec("No test framework detected: set one up before feature work (playbooks/engineering/tdd.md).")
if (packages.length && !ci.length) rec("No CI detected: add a pipeline that runs lint + tests on every push (playbooks/backend/operations.md).")
if (frontend.length && backend.length && !contracts.length && !(workspace.docs?.contracts)) rec("Frontend and backend but no API contract file: freeze one before parallel work (playbooks/backend/api-design.md).")
if (frontend.length) rec("Frontend present: for UI libraries and motion, also run playbooks/frontend/ui-taste/scripts/detect-stack.mjs.")
if ((data.length || result.data.databases.length) && !data.some((d) => /migrat|Prisma|Drizzle|Alembic|Flyway|Liquibase|Ecto|Active Record|Diesel|SQLx|goose|Django ORM|TypeORM|Sequelize|Knex|Kysely|MikroORM|Eloquent|Doctrine|GORM|Ent/i.test(d))) rec("Database without a detected migration tool: plan schema changes as migrations (playbooks/backend/data.md).")
if (composeFiles.length === 0 && result.data.databases.length) rec("Database used but no compose file: consider a docker compose file for reproducible local services.")

// ---------- output ----------
if (opts.json) {
  console.log(JSON.stringify(result, null, 2))
  process.exit(0)
}

const line = (k, v) => console.log(`  ${k.padEnd(16)} ${Array.isArray(v) ? (v.length ? v.join(", ") : "-") : v ?? "-"}`)
console.log("\nsuperskill stack report")
console.log("-----------------------")
line("root", root)
line("languages", languages)
line("frontend", frontend)
line("backend", backend)
line("data libs", data)
line("databases", result.data.databases)
line("tests", tests)
line("package manager", packageManager ?? "-")
line("monorepo", monorepo)
line("docker", [...result.docker.dockerfiles, ...result.docker.compose])
line("compose images", result.docker.services)
line("CI", ci)
line("deploy / IaC", result.deploy)
line("API contracts", contracts.slice(0, 10).concat(contracts.length > 10 ? [`... +${contracts.length - 10}`] : []))
line("agent files", workspace.agentFiles)
if (workspace.docs) {
  const d = workspace.docs
  line("workspace", `docs/superskill (brief: ${d.brief ? "yes" : "no"}, prd ${d.prd}, rfc ${d.rfc}, adr ${d.adr}, contracts ${d.contracts}, work orders ${d.workOrders}, marketing ${d.marketing}, releases ${d.releases})`)
} else line("workspace", "none (run init.mjs)")
if (packages.length > 1 || (packages.length === 1 && packages[0].dir !== ".")) {
  console.log("\nPackages:")
  for (const p of packages) {
    const bits = [...p.frameworks, ...p.data, ...p.notes].join(", ")
    console.log(`  ${p.dir.padEnd(24)} ${p.ecosystem.padEnd(10)} ${bits || "-"}`)
  }
}
if (result.recommendations.length) {
  console.log("\nRecommendations:")
  for (const r of result.recommendations) console.log(`  - ${r}`)
}
console.log("")
