// superskill: shared helpers for the workspace scripts. No dependencies.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
export const TEMPLATES_DIR = path.join(SKILL_DIR, "templates")
export const DEFAULT_DOCS = "docs/superskill"
export const SCRATCH = ".superskill"
export const DOC_DIRS = ["prd", "rfc", "adr", "contracts", "work-orders", "marketing", "releases"]
export const ROLES = ["frontend", "backend", "marketing", "qa"]
export const STATUSES = ["todo", "in_progress", "review", "done", "blocked"]

// Minimal argv parser: positionals plus --flag and --key value / --key=value.
export function parseArgs(argv, valued = []) {
  const out = { _: [], flags: {} }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split(/=(.*)/s)
      if (inline !== undefined) out.flags[k] = inline
      else if (valued.includes(k)) {
        if (i + 1 >= argv.length) die(`--${k} needs a value`)
        out.flags[k] = argv[++i]
      } else out.flags[k] = true
    } else if (a === "-h") out.flags.help = true
    else out._.push(a)
  }
  return out
}

export function die(msg, code = 1) {
  console.error(`superskill: ${msg}`)
  process.exit(code)
}

export const today = () => new Date().toISOString().slice(0, 10)

export function slugify(s) {
  return String(s)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "untitled"
}

// Project root = nearest ancestor with .git, docs/superskill or .superskill; else cwd.
export function findProjectRoot(start = process.cwd()) {
  let cur = path.resolve(start)
  while (true) {
    if ([".git", DEFAULT_DOCS, SCRATCH].some((m) => fs.existsSync(path.join(cur, m)))) return cur
    const parent = path.dirname(cur)
    if (parent === cur) return path.resolve(start)
    cur = parent
  }
}

// Docs dir: --dir flag, else the one recorded by init (.superskill/config.json), else the default.
export function resolveDocsDir(root, flagDir) {
  if (flagDir) return path.resolve(root, flagDir)
  const cfg = readJson(path.join(root, SCRATCH, "config.json"))
  return path.resolve(root, cfg?.docsDir ?? DEFAULT_DOCS)
}

export function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) } catch { return null }
}

// Tiny YAML-frontmatter reader: scalars, inline [a, b] lists and "- item" block lists.
export function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!m) return null
  const data = {}
  let listKey = null
  const pending = new Set() // keys with an empty value that may become block lists
  for (const raw of m[1].split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "")
    if (!line.trim()) continue
    const item = line.match(/^\s*-\s+(.*)$/)
    if (item && listKey) { data[listKey].push(unquote(item[1])); pending.delete(listKey); continue }
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!kv) continue
    const [, key, value] = kv
    listKey = null
    if (value === "") { data[key] = []; listKey = key; pending.add(key); continue }
    if (value.startsWith("[") && value.endsWith("]")) {
      data[key] = value.slice(1, -1).split(",").map((v) => unquote(v.trim())).filter(Boolean)
    } else data[key] = unquote(value)
  }
  for (const k of pending) data[k] = ""
  return data
}

const unquote = (v) => v.replace(/^(["'])(.*)\1$/, "$2")

export function fill(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (all, k) => (k in vars ? vars[k] : all))
}
