#!/usr/bin/env node
// Internal markdown link checker for this repository. Zero dependencies, Node >= 18.
//
//   node scripts/check-links.mjs [root] [--no-anchors] [--json]
//
// Checks every *.md file under root (skipping .git, node_modules, dist, build):
//   - relative links [text](path) and reference definitions [id]: path -> the file or folder exists
//   - anchors (#heading) on .md targets and same-file anchors -> a heading with that GitHub slug exists
// External links (http:, https:, mailto:, ...) are not fetched. Links inside code blocks and inline
// code are ignored. Exit code 1 when anything is broken.

import fs from "node:fs"
import path from "node:path"

const args = process.argv.slice(2)
if (args.includes("-h") || args.includes("--help")) {
  console.log("Usage: node scripts/check-links.mjs [root] [--no-anchors] [--json]")
  process.exit(0)
}
const checkAnchors = !args.includes("--no-anchors")
const asJson = args.includes("--json")
const root = path.resolve(args.find((a) => !a.startsWith("--")) ?? ".")
const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".next", "coverage", ".superskill"])

// Agent worktrees are other checkouts of this repository, not part of it.
const SKIP_PATHS = new Set([path.join(".claude", "worktrees")])

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const full = path.join(dir, entry.name)
      if (!SKIP_DIRS.has(entry.name) && !SKIP_PATHS.has(path.relative(root, full))) walk(full, out)
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      out.push(path.join(dir, entry.name))
    }
  }
  return out
}

// Blank out fenced code blocks, HTML comments and inline code, keeping line numbers.
function stripCode(text) {
  const lines = text.split("\n")
  let fence = null
  const kept = lines.map((line) => {
    const m = line.match(/^\s{0,3}(`{3,}|~{3,})/)
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null
      return ""
    }
    if (m) { fence = m[1]; return "" }
    return line.replace(/`+[^`]*`+/g, "")
  })
  return kept.join("\n").replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ""))
}

// GitHub-style heading slug.
function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-")
}

const anchorCache = new Map()
function anchorsOf(file) {
  if (anchorCache.has(file)) return anchorCache.get(file)
  const set = new Set()
  const counts = new Map()
  const text = stripCode(fs.readFileSync(file, "utf8"))
  for (const line of text.split("\n")) {
    const m = line.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/)
    if (!m) continue
    const base = slugify(m[1])
    const n = counts.get(base) ?? 0
    counts.set(base, n + 1)
    set.add(n === 0 ? base : `${base}-${n}`)
  }
  for (const m of text.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) set.add(m[1])
  anchorCache.set(file, set)
  return set
}

function extractLinks(text) {
  const links = []
  const lines = text.split("\n")
  lines.forEach((line, i) => {
    // Inline links and images: [text](target "title") - allow one level of nested brackets in text.
    for (const m of line.matchAll(/!?\[(?:[^\[\]]|\[[^\]]*\])*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      links.push({ target: m[1], line: i + 1 })
    }
    // Reference definitions: [id]: target
    const ref = line.match(/^\s{0,3}\[[^\]]+\]:\s+<?(\S+?)>?(?:\s+.*)?$/)
    if (ref) links.push({ target: ref[1], line: i + 1 })
    // HTML src/href attributes
    for (const m of line.matchAll(/\s(?:src|href)="([^"]+)"/g)) links.push({ target: m[1], line: i + 1 })
  })
  return links
}

const files = walk(root).sort()
// Site routes: a guide links to another page as /docs/<slug>, which the site builds from
// apps/jarvis-site/src/docs/sources.ts (some pages, like /docs/cli, have no markdown file).
const siteSources = path.join(root, "apps", "jarvis-site", "src", "docs", "sources.ts")
const siteSlugs = new Set(fs.existsSync(siteSources) ? [...fs.readFileSync(siteSources, "utf8").matchAll(/slug: "([^"]+)"/g)].map((m) => m[1]) : [])

const broken = []
let checked = 0

for (const file of files) {
  const text = stripCode(fs.readFileSync(file, "utf8"))
  for (const { target, line } of extractLinks(text)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue // http:, https:, mailto:, data:, ...
    if (target.startsWith("//")) continue
    checked++
    const hashAt = target.indexOf("#")
    const rawPath = hashAt >= 0 ? target.slice(0, hashAt) : target
    const anchor = hashAt >= 0 ? decodeURIComponent(target.slice(hashAt + 1)) : ""
    let decodedPath
    try { decodedPath = decodeURIComponent(rawPath.split("?")[0]) } catch { decodedPath = rawPath }
    const resolved = decodedPath
      ? decodedPath.startsWith("/") ? path.join(root, decodedPath) : path.resolve(path.dirname(file), decodedPath)
      : file
    const rel = path.relative(root, file)
    const route = decodedPath.match(/^\/docs\/?([a-z0-9-]*)\/?$/)
    if (route && (route[1] === "" || siteSlugs.has(route[1]))) continue
    if (!fs.existsSync(resolved)) {
      broken.push({ file: rel, line, target, reason: "missing file" })
      continue
    }
    if (checkAnchors && anchor && resolved.toLowerCase().endsWith(".md") && fs.statSync(resolved).isFile()) {
      if (!anchorsOf(resolved).has(anchor.toLowerCase())) {
        broken.push({ file: rel, line, target, reason: "missing anchor" })
      }
    }
  }
}

if (asJson) {
  console.log(JSON.stringify({ root, files: files.length, links: checked, broken }, null, 2))
} else {
  for (const b of broken) console.log(`broken: ${b.file}:${b.line} -> ${b.target} (${b.reason})`)
  console.log(`check-links: ${files.length} files, ${checked} internal links, ${broken.length} broken`)
}
process.exit(broken.length ? 1 : 0)
