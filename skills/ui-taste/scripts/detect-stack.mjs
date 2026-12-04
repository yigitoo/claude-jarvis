#!/usr/bin/env node
// ui-taste: read-only project stack detector. No dependencies.
// Usage: node detect-stack.mjs [projectDir] [--json]

import fs from "node:fs"
import path from "node:path"

const args = process.argv.slice(2)
const asJson = args.includes("--json")
const startDir = path.resolve(args.find((a) => !a.startsWith("--")) ?? process.cwd())

function findUp(file, dir) {
  let cur = dir
  while (true) {
    const p = path.join(cur, file)
    if (fs.existsSync(p)) return p
    const parent = path.dirname(cur)
    if (parent === cur) return null
    cur = parent
  }
}
const readJson = (p) => {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) } catch { return null }
}
const exists = (...p) => fs.existsSync(path.join(...p))

const pkgPath = findUp("package.json", startDir)
if (!pkgPath) {
  const msg = { error: "No package.json found", dir: startDir }
  console.log(asJson ? JSON.stringify(msg, null, 2) : `ui-taste: no package.json found from ${startDir}`)
  process.exit(1)
}
const root = path.dirname(pkgPath)
const pkg = readJson(pkgPath) ?? {}
const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}), ...(pkg.peerDependencies ?? {}) }
const has = (name) => Object.prototype.hasOwnProperty.call(deps, name)
const ver = (name) => (has(name) ? String(deps[name]) : null)
const major = (v) => {
  const m = v && String(v).match(/(\d+)/)
  return m ? Number(m[1]) : null
}

// Package manager
let packageManager = "npm"
let runner = "npx"
const pmField = pkg.packageManager ? String(pkg.packageManager).split("@")[0] : null
const lock = (f) => findUp(f, root)
if (pmField === "pnpm" || lock("pnpm-lock.yaml")) { packageManager = "pnpm"; runner = "pnpm dlx" }
else if (pmField === "bun" || lock("bun.lock") || lock("bun.lockb")) { packageManager = "bun"; runner = "bunx --bun" }
else if (pmField === "yarn" || lock("yarn.lock")) { packageManager = "yarn"; runner = "yarn dlx" }

// Framework
let framework = "unknown"
if (has("next")) {
  const appDir = exists(root, "app") || exists(root, "src", "app")
  const pagesDir = exists(root, "pages") || exists(root, "src", "pages")
  framework = `next (${appDir ? "app router" : pagesDir ? "pages router" : "router unknown"})`
} else if (has("@remix-run/react") || has("react-router")) framework = has("@remix-run/react") ? "remix" : "react-router"
else if (has("@tanstack/react-start")) framework = "tanstack-start"
else if (has("astro")) framework = "astro"
else if (has("vite")) framework = "vite"
else if (has("gatsby")) framework = "gatsby"

// Tailwind
let tailwind = null
if (has("tailwindcss")) {
  const m = major(ver("tailwindcss"))
  const hasConfig = ["tailwind.config.js", "tailwind.config.ts", "tailwind.config.mjs", "tailwind.config.cjs"].some((f) => exists(root, f))
  tailwind = m ? `v${m}` : hasConfig ? "v3 (config file)" : "v4 (no config file)"
}

// shadcn
const componentsJsonPath = path.join(root, "components.json")
const cj = fs.existsSync(componentsJsonPath) ? readJson(componentsJsonPath) : null
let base = null
if (cj) {
  // Mirrors shadcn's getBase(): the base is the style prefix ("base-nova", "radix-luma",
  // "aria-vega", "ui-sdk-..."); unprefixed legacy styles (new-york, default) are radix.
  const style = typeof cj.style === "string" ? cj.style : ""
  const prefix = ["ui-sdk", "base", "radix", "aria"].find((p) => style.startsWith(`${p}-`))
  if (cj.base) base = cj.base
  else if (prefix) base = prefix
  else base = "radix"
}
const registries = cj?.registries ? Object.keys(cj.registries) : []

// UI dirs
const uiDirCandidates = ["components/ui", "src/components/ui"]
const uiDir = uiDirCandidates.find((d) => exists(root, d)) ?? null
const installedUi = uiDir
  ? fs.readdirSync(path.join(root, uiDir)).filter((f) => /\.(t|j)sx?$/.test(f)).map((f) => f.replace(/\.(t|j)sx?$/, ""))
  : []

// Libraries of interest
const libs = {
  motion: ver("motion"),
  "framer-motion": ver("framer-motion"),
  gsap: ver("gsap"),
  "@gsap/react": ver("@gsap/react"),
  "@formkit/auto-animate": ver("@formkit/auto-animate"),
  "@animate-ui/react": ver("@animate-ui/react"),
  "radix-ui": ver("radix-ui"),
  "@base-ui/react": ver("@base-ui/react"),
  "react-aria-components": ver("react-aria-components"),
  sonner: ver("sonner"),
  vaul: ver("vaul"),
  cmdk: ver("cmdk"),
  three: ver("three"),
  ogl: ver("ogl"),
  "lucide-react": ver("lucide-react"),
}
const installedLibs = Object.fromEntries(Object.entries(libs).filter(([, v]) => v))

const result = {
  root,
  framework,
  react: ver("react"),
  typescript: has("typescript") || exists(root, "tsconfig.json"),
  tailwind,
  packageManager,
  runner,
  shadcn: cj ? { componentsJson: true, base: base ?? "unknown", style: cj.style ?? null, iconLibrary: cj.iconLibrary ?? null, registries, uiDir, installedUi } : { componentsJson: false },
  libraries: installedLibs,
  recommendations: [],
}

// Recommendations
const rec = (s) => result.recommendations.push(s)
if (!cj) rec(`No components.json: run \`${runner} shadcn@latest init\` (Base UI default; -b radix to choose Radix).`)
if (has("framer-motion") && !has("motion")) rec("framer-motion found: new code should import from `motion/react` (npm i motion).")
if (!has("motion") && !has("framer-motion") && !has("gsap")) rec("No motion engine: add `motion` for React UI animation when needed.")
if (has("motion") && has("gsap")) rec("Both Motion and GSAP installed: keep GSAP isolated to scroll-storytelling sections; never animate one element with both.")
if (has("gsap") && !has("@gsap/react")) rec("gsap without @gsap/react: add it and use useGSAP() for cleanup.")
if (base === "base" && has("vaul")) rec("Base UI project with vaul: prefer shadcn's Base UI drawer for new drawers.")
if (base === "radix" && (has("@base-ui/react"))) rec("Radix project also has @base-ui/react: avoid mixing primitive libraries.")
if (cj && !installedLibs.sonner && base !== "base") rec(`Toasts on ${base ?? "this"} base: \`${runner} shadcn@latest add sonner\`.`)
if (cj && base === "base" && !installedUi.includes("toast")) rec(`Toasts on Base UI: \`${runner} shadcn@latest add toast\`.`)
if (installedLibs.three || installedLibs.ogl) rec("WebGL libs present: lazy-load effects with ssr:false and provide reduced-motion fallbacks.")
if (tailwind && tailwind.startsWith("v3")) rec("Tailwind v3: some registry items target v4 syntax; check diffs after install.")

if (asJson) {
  console.log(JSON.stringify(result, null, 2))
} else {
  const line = (k, v) => console.log(`  ${k.padEnd(16)} ${v}`)
  console.log("\nui-taste stack report")
  console.log("---------------------")
  line("root", root)
  line("framework", framework)
  line("react", result.react ?? "-")
  line("typescript", result.typescript ? "yes" : "no")
  line("tailwind", tailwind ?? "-")
  line("package manager", `${packageManager}  (runner: ${runner})`)
  if (cj) {
    line("shadcn base", base ?? "unknown")
    line("shadcn style", cj.style ?? "-")
    line("icon library", cj.iconLibrary ?? "-")
    line("registries", registries.length ? registries.join(", ") : "(none declared; directory namespaces resolve automatically)")
    line("ui dir", uiDir ?? "-")
    line("installed ui", installedUi.length ? `${installedUi.length}: ${installedUi.slice(0, 30).join(", ")}${installedUi.length > 30 ? " ..." : ""}` : "-")
  } else {
    line("shadcn", "not initialized")
  }
  line("libraries", Object.keys(installedLibs).length ? Object.entries(installedLibs).map(([k, v]) => `${k}@${v}`).join(", ") : "-")
  if (result.recommendations.length) {
    console.log("\nRecommendations:")
    for (const r of result.recommendations) console.log(`  - ${r}`)
  }
  console.log("")
}
