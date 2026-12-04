#!/usr/bin/env node
// ui-taste: add the curated registries to components.json (merges; never removes keys).
// Usage: node setup-registries.mjs [projectDir] [--dry-run] [--only=@magicui,@coss]

import fs from "node:fs"
import path from "node:path"

const REGISTRIES = {
  "@magicui": "https://magicui.design/r/{name}",
  "@motion-primitives": "https://motion-primitives.com/c/{name}.json",
  "@react-bits": "https://reactbits.dev/r/{name}.json",
  "@animate-ui": "https://animate-ui.com/r/{name}.json",
  "@coss": "https://coss.com/ui/r/{name}.json",
}

const args = process.argv.slice(2)
const dryRun = args.includes("--dry-run")
const onlyArg = args.find((a) => a.startsWith("--only="))
const only = onlyArg ? onlyArg.slice(7).split(",").map((s) => s.trim()).filter(Boolean) : null
const dir = path.resolve(args.find((a) => !a.startsWith("--")) ?? process.cwd())
const file = path.join(dir, "components.json")

if (!fs.existsSync(file)) {
  console.error(`ui-taste: ${file} not found. Run \`npx shadcn@latest init\` first.`)
  process.exit(1)
}

let json
try {
  json = JSON.parse(fs.readFileSync(file, "utf8"))
} catch (e) {
  console.error(`ui-taste: could not parse ${file}: ${e.message}`)
  process.exit(1)
}

const wanted = Object.entries(REGISTRIES).filter(([k]) => !only || only.includes(k))
json.registries = json.registries ?? {}
const added = []
const kept = []
for (const [name, url] of wanted) {
  if (json.registries[name]) kept.push(name)
  else {
    json.registries[name] = url
    added.push(name)
  }
}

const out = JSON.stringify(json, null, 2) + "\n"
if (dryRun) {
  console.log(`[dry-run] would add: ${added.join(", ") || "(nothing)"}; already present: ${kept.join(", ") || "-"}`)
  console.log(out)
} else {
  if (added.length) fs.writeFileSync(file, out)
  console.log(`ui-taste: added ${added.join(", ") || "nothing"}${kept.length ? `; kept existing ${kept.join(", ")}` : ""}.`)
}
console.log("Origin UI legacy (Radix) installs by URL: npx shadcn@latest add https://coss.com/origin/r/comp-01.json")
