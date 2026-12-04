#!/usr/bin/env node
// ui-taste: slop-scan - flags greppable "AI slop" tells in UI source. Read-only. No dependencies.
// Usage: node slop-scan.mjs [paths...] [--json] [--strict] [--threshold N] [--config file] [--quiet]
// Config: .slopscanrc.json in the current dir or the first scanned dir (see references/anti-slop.md).
// Inline suppression: "slop-scan-ignore" on the line or "slop-scan-ignore-next-line" on the line above;
// "slop-scan-ignore-file" anywhere in a file skips it.

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

// ---------------------------------------------------------------- defaults

export const DEFAULTS = {
  threshold: 10,
  extensions: [".tsx", ".jsx", ".html", ".htm", ".css", ".scss", ".vue", ".svelte", ".astro", ".md", ".mdx"],
  ignore: [],
  disable: [],
  allowWords: [],
  extraWords: [],
  allowHues: [],
  limits: {
    backdropBlur: 2, // more than N backdrop blurs in the project
    shadow2xl: 3, // more than N shadow-2xl
    largeRadius: 8, // more than N rounded-2xl/3xl AND they dominate radius usage
    accentHues: 2, // more than N non-state hue groups (state = red, amber/orange/yellow, green)
    scrollReveal: 3, // more than N scroll-triggered reveals
    hoverScale: 3, // more than N hover:scale-105+
    genericCta: 2, // more than N "Get started" / "Learn more" labels
  },
}

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".next", ".nuxt", ".svelte-kit", ".astro", ".turbo", ".vercel", ".output",
  "dist", "build", "out", "coverage", "vendor", "storybook-static", ".cache",
])

export const HYPE_WORDS = [
  "unlock", "unlocks", "unlocking", "elevate", "elevates", "elevating", "seamless", "seamlessly",
  "revolutionize", "revolutionizes", "revolutionizing", "revolutionary", "supercharge", "supercharged", "supercharges",
  "empower", "empowers", "empowering", "streamline", "streamlines", "streamlined", "effortless", "effortlessly",
  "unleash", "unleashes", "game-changer", "game-changing", "cutting-edge", "next-gen", "next-level",
  "skyrocket", "skyrockets", "world-class", "best-in-class", "all-in-one", "the power of",
]

const RULES = {
  "ai-gradient": { weight: 3, fix: "Use the brand's single accent as a solid color; if a gradient is earned, keep it in one hue family, once per page." },
  "gradient-text": { weight: 2, fix: "Emphasize with size, weight and position. Gradient text at most once (logo or one hero word)." },
  "glass-overuse": { weight: 2, fix: "Pick one surface strategy (border, shadow or tonal). Keep translucency for one place where real content sits behind it." },
  "glow": { weight: 2, fix: "Depth has a direction: small y-offset, neutral color, low opacity. On dark, use a lighter surface or a 1px border." },
  "shadow-heavy": { weight: 2, fix: "Use a 3-token shadow scale (sm/md/lg); reserve the largest for modals." },
  "radius-density": { weight: 3, fix: "Use a size-proportional radius scale (e.g. 4/6/10/16 px); large radii only on large containers." },
  "emoji": { weight: 1, fix: "Use one icon set at one stroke width where icons aid recognition; headings and buttons carry words." },
  "emoji-heading": { weight: 2, fix: "Remove the emoji from the heading; let the words carry it." },
  "sparkles-icon": { weight: 1, fix: "Use an icon that names the action (summarize, generate, search) or a precise label instead of the generic AI glyph." },
  "hype-copy": { weight: 2, fix: "Say what it does, for whom, with a concrete noun (and a number if one exists)." },
  "exclamation": { weight: 1, fix: "Use calm, specific statements; keep exclamation for at most one real celebration per flow." },
  "title-case": { weight: 1, fix: "Use sentence case for headings, buttons and labels." },
  "generic-cta": { weight: 1, fix: "Name the outcome: \"Create a workspace\", \"See pricing\", \"Import from Jira\"." },
  "placeholder-copy": { weight: 2, fix: "Use realistic domain content or explicit [placeholder] markers the owner must fill." },
  "accent-hues": { weight: 3, fix: "Neutral ramp + one accent + semantic states only; move raw palette classes to semantic tokens." },
  "scroll-reveal": { weight: 2, fix: "Content is visible on load; keep at most one choreographed moment per page." },
  "hover-scale": { weight: 1, fix: "Hover affordance on interactive elements only, as a subtle background/border change; scale only on press (0.97-0.98)." },
}

// ---------------------------------------------------------------- color helpers

const PURPLE_FAMILIES = new Set(["purple", "indigo", "violet", "fuchsia"])
const TW_HUES = {
  red: "red", rose: "red",
  orange: "amber", amber: "amber", yellow: "amber",
  lime: "green", green: "green", emerald: "green",
  teal: "blue", cyan: "blue", sky: "blue", blue: "blue",
  indigo: "purple", violet: "purple", purple: "purple", fuchsia: "purple",
  pink: "pink",
}
const STATE_GROUPS = new Set(["red", "amber", "green"])

function hexToHsl(hex) {
  let h = hex.replace("#", "")
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split("").map((c) => c + c).join("")
  if (h.length !== 6 && h.length !== 8) return null
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let hue
  if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60
  else if (max === g) hue = ((b - r) / d + 2) * 60
  else hue = ((r - g) / d + 4) * 60
  return { h: hue, s, l }
}

function hueGroup(h) {
  if (h >= 345 || h < 15) return "red"
  if (h < 65) return "amber"
  if (h < 170) return "green"
  if (h < 235) return "blue"
  if (h < 320) return "purple"
  return "pink"
}

// Returns a hue group for a CSS color token, or null for neutrals / unknown.
function cssColorGroup(token) {
  const t = token.toLowerCase()
  if (t.startsWith("#")) {
    const c = hexToHsl(t)
    if (!c || c.s < 0.35 || c.l < 0.15 || c.l > 0.92) return null
    return hueGroup(c.h)
  }
  let m = t.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/)
  if (m) return cssColorGroup("#" + m.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join(""))
  m = t.match(/^hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%/)
  if (m) return Number(m[2]) < 35 ? null : hueGroup(((Number(m[1]) % 360) + 360) % 360)
  m = t.match(/^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)/)
  if (m) {
    const C = Number(m[2]), H = Number(m[3])
    if (C < 0.08) return null
    // OKLCH hues: red ~25, amber ~70, green ~145, blue ~250, indigo/purple ~270-310, pink ~350
    if (H >= 268 && H < 335) return "purple"
    if (H >= 335 || H < 15) return H >= 345 || H < 15 ? "red" : "pink"
    if (H < 95) return H < 40 ? "red" : "amber"
    if (H < 180) return "green"
    return "blue"
  }
  const named = { purple: "purple", violet: "purple", indigo: "purple", fuchsia: "purple", magenta: "purple", blueviolet: "purple", mediumpurple: "purple", rebeccapurple: "purple", darkviolet: "purple", mediumslateblue: "purple" }
  return named[t] ?? null
}

const CSS_COLOR_RE = /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch)\([^)]*\)|\b(?:purple|violet|indigo|fuchsia|magenta|blueviolet|mediumpurple|rebeccapurple|darkviolet|mediumslateblue)\b/g

// ---------------------------------------------------------------- config & files

function readJson(p) {
  let text
  try { text = fs.readFileSync(p, "utf8") } catch { return null }
  try { return JSON.parse(text) } catch (err) {
    process.stderr.write(`slop-scan: ignoring ${p}: not valid JSON (${err.message}). Comments are not allowed.\n`)
    return null
  }
}

export function loadConfig(explicitPath, searchDirs) {
  let user = null
  let source = null
  if (explicitPath) {
    user = readJson(explicitPath)
    if (!user) throw new Error(`cannot read config ${explicitPath}`)
    source = explicitPath
  } else {
    for (const d of searchDirs) {
      const p = path.join(d, ".slopscanrc.json")
      if (fs.existsSync(p)) { user = readJson(p); source = p; break }
    }
  }
  return mergeConfig(user ?? {}, source)
}

export function mergeConfig(user, source = null) {
  return {
    ...DEFAULTS,
    ...user,
    limits: { ...DEFAULTS.limits, ...(user.limits ?? {}) },
    source,
  }
}

function globToRe(glob) {
  let re = ""
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === "*" && glob[i + 1] === "*") { re += ".*"; i++; if (glob[i + 1] === "/") i++ }
    else if (c === "*") re += "[^/]*"
    else if (c === "?") re += "[^/]"
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&")
  }
  return new RegExp(`(^|/)${re}($|/)`)
}

function walk(target, exts, ignoreRes, out, base) {
  let st
  try { st = fs.statSync(target) } catch { return }
  const rel = path.relative(base, target).split(path.sep).join("/")
  if (rel && ignoreRes.some((r) => r.test(rel))) return
  if (st.isDirectory()) {
    if (SKIP_DIRS.has(path.basename(target)) && rel) return
    for (const e of fs.readdirSync(target).sort()) walk(path.join(target, e), exts, ignoreRes, out, base)
  } else if (st.isFile() && exts.includes(path.extname(target).toLowerCase())) {
    if (st.size <= 1024 * 1024) out.push(target)
  }
}

// ---------------------------------------------------------------- scanning

const EMOJI_RE = /\p{Extended_Pictographic}/u
const EMOJI_ALLOWED = /[\u00a9\u00ae\u2122\u2190-\u21ff\u2318\u2325\u2328\u23ce\u2713\u2714\u2715\u2716\u2717]/gu
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*|<!--|\{\s*\/\*)/
const HEADING_CTX = /<h[1-6][\s>]|<(?:Card|Dialog|Sheet|Alert|Drawer)?Title\b|<button\b|<Button\b|^\s{0,3}#{1,6}\s/
const GRADIENT_TW = /\bbg-(?:gradient-to|linear-to|linear-\d|radial|conic)/
const STOP_TW = /\b(?:from|via|to)-(red|rose|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink)-\d{2,3}\b|\b(?:from|via|to)-\[(#[0-9a-fA-F]{3,8})\]/g
const TW_COLOR = /(?<![\w-])(?:[a-z]+:)*(?:bg|text|border|from|via|to|ring|fill|stroke|shadow|outline|decoration|accent|caret|divide|placeholder)-(red|rose|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink)-\d{2,3}\b/g
const TW_ARB_COLOR = /(?<![\w-])(?:[a-z]+:)*(?:bg|text|border|ring|fill|stroke)-\[(#[0-9a-fA-F]{3,8})\]/g
const MINOR_WORDS = new Set(["For", "The", "And", "Your", "With", "To", "Of", "In", "On", "A", "An", "Or", "At", "By"])

function stripMdInline(line) {
  return line.replace(/`[^`]*`/g, "``")
}

function textNodes(line) {
  // Visible text between tags on one line: >text<
  const out = []
  const re = />([^<>{}]+)</g
  let m
  while ((m = re.exec(line))) if (/[A-Za-z]/.test(m[1])) out.push(m[1].trim())
  return out
}

export function scanSource(rel, content, cfg, acc) {
  const ext = path.extname(rel).toLowerCase()
  const isMd = ext === ".md" || ext === ".mdx"
  const isCss = ext === ".css" || ext === ".scss"
  const isMarkup = !isMd && !isCss
  if (/slop-scan-ignore-file/.test(content)) return []
  const lines = content.split(/\r?\n/)
  const findings = []
  const disabled = new Set(cfg.disable)
  const allowHues = new Set(cfg.allowHues.map((h) => TW_HUES[h] ?? h))
  const allowWords = new Set(cfg.allowWords.map((w) => w.toLowerCase()))
  const words = [...HYPE_WORDS, ...cfg.extraWords.map((w) => w.toLowerCase())].filter((w) => !allowWords.has(w))
  const hypeRe = words.length
    ? new RegExp(`(?<![\\w.$-])(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")).join("|")})(?![\\w(=$-])`, "gi")
    : null

  const add = (rule, i, message, extra = {}) => {
    if (disabled.has(rule)) return
    if (findings.some((f) => f.rule === rule && f.line === i + 1)) return
    findings.push({ rule, file: rel, line: i + 1, weight: RULES[rule].weight, message, fix: RULES[rule].fix, excerpt: lines[i].trim().slice(0, 140), ...extra })
  }
  const note = (key, i, extra) => {
    if (!acc[key]) acc[key] = []
    acc[key].push({ file: rel, line: i + 1, excerpt: lines[i].trim().slice(0, 140), ...extra })
  }

  let inFence = false
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]
    if (isMd && /^\s*(```|~~~)/.test(line)) { inFence = !inFence; continue }
    if (inFence) continue
    if (/slop-scan-ignore/.test(line) || (i > 0 && /slop-scan-ignore-next-line/.test(lines[i - 1]))) continue
    if (isMd) line = stripMdInline(line)
    const isComment = !isMd && COMMENT_LINE.test(line)

    // ---- visual: gradients (Tailwind)
    if (!isMd) {
      STOP_TW.lastIndex = 0
      let m, purple = []
      while ((m = STOP_TW.exec(line))) {
        const fam = m[1] ? TW_HUES[m[1]] : cssColorGroup(m[2])
        if (fam === "purple" && !allowHues.has("purple") && !(m[1] && allowHues.has(m[1]))) purple.push(m[0])
      }
      if (purple.length) {
        const win = lines.slice(Math.max(0, i - 3), i + 4).join(" ")
        if (GRADIENT_TW.test(win)) add("ai-gradient", i, `Purple/indigo gradient (${purple.join(", ")})`)
      }
      // CSS gradients
      const g = line.match(/(?:linear|radial|conic)-gradient\((.*)/)
      if (g && !allowHues.has("purple")) {
        const tokens = g[1].match(CSS_COLOR_RE) ?? []
        if (tokens.some((t) => cssColorGroup(t) === "purple")) add("ai-gradient", i, "Purple/indigo CSS gradient")
      }
    }

    // ---- gradient text
    if (!isMd) {
      const win = lines.slice(Math.max(0, i - 1), i + 2).join(" ")
      if (/\bbg-clip-text\b/.test(line) && /\btext-transparent\b/.test(win)) add("gradient-text", i, "Gradient text (bg-clip-text + text-transparent)")
      else if (/background-clip\s*:\s*text/.test(line) && !findings.some((f) => f.rule === "gradient-text" && f.line === i)) add("gradient-text", i, "Gradient text (background-clip: text)")
    }

    // ---- counters for project-level rules
    if (!isMd) {
      if (/\bbackdrop-blur(?:-[\w[\].]+)?\b|backdrop-filter\s*:\s*blur/.test(line)) note("blur", i)
      if (/\bshadow-2xl\b/.test(line)) note("shadow2xl", i)
      const rounded = line.match(/\brounded(?:-[trblse]{1,2})?(?:-(?:none|xs|sm|md|lg|xl|2xl|3xl|4xl|full|\[[^\]]+\]))?(?![\w-])/g) ?? []
      for (const r of rounded) note(/-(?:2xl|3xl|4xl)$/.test(r) ? "radiusLarge" : "radiusOther", i)
      if (/\bwhileInView\b|\bdata-aos=|\buseInView\(|<(?:BlurFade|ScrollReveal|FadeIn|InView|AnimatedSection)\b|ScrollTrigger\.create\(/.test(line)) note("scrollReveal", i)
      if (/\bhover:scale-(?:10[5-9]|11\d|12\d)\b/.test(line)) note("hoverScale", i)
      TW_COLOR.lastIndex = 0
      let m
      while ((m = TW_COLOR.exec(line))) note("hue", i, { group: TW_HUES[m[1]], token: m[0] })
      TW_ARB_COLOR.lastIndex = 0
      while ((m = TW_ARB_COLOR.exec(line))) { const grp = cssColorGroup(m[1]); if (grp) note("hue", i, { group: grp, token: m[0] }) }
      if (isCss && !/^\s*--/.test(line) && /^\s*(?:color|background(?:-color)?|border(?:-color)?|fill|stroke|outline-color)\s*:/.test(line)) {
        for (const t of line.match(CSS_COLOR_RE) ?? []) { const grp = cssColorGroup(t); if (grp) note("hue", i, { group: grp, token: t }) }
      }
    }

    // ---- glow
    if (!isMd) {
      if (/\bshadow-\[0(?:px)?_0(?:px)?_\d/.test(line) || /\bshadow-(?:purple|indigo|violet|fuchsia|pink|blue|cyan|sky|emerald|rose)-\d{2,3}(?:\/\d+)?\b/.test(line) || /\bdrop-shadow-\[0(?:px)?_0(?:px)?_\d/.test(line))
        add("glow", i, "Zero-offset or colored glow shadow")
      const bs = line.match(/box-shadow\s*:\s*0(?:px)?\s+0(?:px)?\s+(\d+)px[^;]*/)
      if (bs && Number(bs[1]) >= 12 && (bs[0].match(CSS_COLOR_RE) ?? []).some((t) => cssColorGroup(t))) add("glow", i, "Zero-offset colored box-shadow glow")
    }

    if (isCss || isComment) continue

    // ---- emoji
    const stripped = line.replace(EMOJI_ALLOWED, "")
    if (EMOJI_RE.test(stripped)) {
      if (HEADING_CTX.test(line)) add("emoji-heading", i, "Emoji in a heading, title or button")
      else if (!isMd || /^\s*([-*+]|\d+\.)\s+\S*\p{Extended_Pictographic}/u.test(stripped)) add("emoji", i, isMd ? "Emoji used as a bullet/icon" : "Emoji in UI text")
    }

    // ---- sparkles icon
    if (isMarkup && /<(?:Sparkles|Sparkle|WandSparkles|Wand2|Stars)(?:Icon)?\b/.test(line)) add("sparkles-icon", i, "Generic sparkles/wand \"AI\" icon")

    // ---- copy
    const texts = isMarkup ? [...textNodes(line), ...(line.match(/(?:title|alt|placeholder|aria-label|label|description|heading|subtitle|cta)\s*[=:]\s*["'`]([^"'`]+)["'`]/gi) ?? [])] : []
    const proseLine = isMd ? line : null
    // In markup, also treat bare JSX text lines (no code punctuation) as copy.
    const bare = isMarkup && /^\s*[A-Za-z][^<>{}=;()]*[.!?A-Za-z]\s*$/.test(line) && !/^\s*(import|export|return|const|let|var|function|if|else|case|default|type|interface)\b/.test(line) ? line.trim() : null
    const copy = [...texts, ...(bare ? [bare] : []), ...(proseLine ? [proseLine] : [])]
    if (hypeRe) {
      for (const c of copy) {
        hypeRe.lastIndex = 0
        const hits = [...c.matchAll(hypeRe)].map((x) => x[1].toLowerCase())
        if (hits.length) { add("hype-copy", i, `Hype copy: ${[...new Set(hits)].join(", ")}`); break }
      }
    }
    if (copy.some((c) => /[A-Za-z]!(?=\s*$|\s*["'`<]|\s+[A-Z])/.test(c))) add("exclamation", i, "Exclamation mark in UI copy")
    if (copy.some((c) => /\blorem ipsum\b|\bdolor sit amet\b|\bJohn Doe\b|\bJane Doe\b/i.test(c))) add("placeholder-copy", i, "Placeholder copy (lorem ipsum / John Doe)")
    if (isMarkup && /<h[1-6][\s>]|<button\b|<Button\b|Title\b/.test(line)) {
      for (const t of textNodes(line)) {
        const w = t.split(/\s+/).filter((x) => /^[A-Za-z]/.test(x))
        if (w.length >= 4 && w.every((x) => x.length <= 3 && !MINOR_WORDS.has(x) ? true : /^[A-Z]/.test(x)) && w.some((x) => MINOR_WORDS.has(x)))
          add("title-case", i, `Title Case copy: "${t}"`)
      }
    }
    if (isMarkup) {
      for (const t of textNodes(line)) if (/^(get started|learn more)(\s*(->|\u2192))?$/i.test(t)) note("genericCta", i)
    }
  }
  return findings
}

function projectFindings(acc, cfg) {
  const out = []
  const disabled = new Set(cfg.disable)
  const L = cfg.limits
  const mk = (rule, list, message) => {
    if (disabled.has(rule) || !list.length) return
    out.push({ rule, file: list[0].file, line: list[0].line, weight: RULES[rule].weight, message, fix: RULES[rule].fix, excerpt: list[0].excerpt, locations: list.slice(0, 10).map((x) => `${x.file}:${x.line}`) })
  }
  const over = (key, limit) => (acc[key] ?? []).length > limit
  if (over("blur", L.backdropBlur)) mk("glass-overuse", acc.blur, `backdrop-blur used ${acc.blur.length}x (limit ${L.backdropBlur})`)
  if (over("shadow2xl", L.shadow2xl)) mk("shadow-heavy", acc.shadow2xl, `shadow-2xl used ${acc.shadow2xl.length}x (limit ${L.shadow2xl})`)
  const big = (acc.radiusLarge ?? []).length, other = (acc.radiusOther ?? []).length
  if (big > L.largeRadius && big / (big + other) > 0.5) mk("radius-density", acc.radiusLarge, `rounded-2xl/3xl used ${big}x, ${Math.round((100 * big) / (big + other))}% of all radii`)
  if (over("scrollReveal", L.scrollReveal)) mk("scroll-reveal", acc.scrollReveal, `${acc.scrollReveal.length} scroll-triggered reveals (limit ${L.scrollReveal})`)
  if (over("hoverScale", L.hoverScale)) mk("hover-scale", acc.hoverScale, `hover:scale-105+ used ${acc.hoverScale.length}x (limit ${L.hoverScale})`)
  if (over("genericCta", L.genericCta)) mk("generic-cta", acc.genericCta, `"Get started"/"Learn more" used ${acc.genericCta.length}x (limit ${L.genericCta})`)
  const allow = new Set(cfg.allowHues.map((h) => TW_HUES[h] ?? h))
  const byGroup = new Map()
  for (const h of acc.hue ?? []) if (!allow.has(h.group) && !byGroup.has(h.group)) byGroup.set(h.group, h)
  const accents = [...byGroup.keys()].filter((g) => !STATE_GROUPS.has(g))
  if (accents.length > L.accentHues) {
    const list = accents.map((g) => byGroup.get(g))
    mk("accent-hues", list, `${accents.length} accent hue families (${accents.join(", ")}) plus states; limit ${L.accentHues}`)
  }
  return out
}

export function scan(paths, cfg, cwd = process.cwd()) {
  const exts = cfg.extensions.map((e) => e.toLowerCase())
  const ignoreRes = cfg.ignore.map(globToRe)
  const files = []
  for (const p of paths) {
    const abs = path.resolve(cwd, p)
    walk(abs, exts, ignoreRes, files, fs.statSync(abs).isDirectory() ? abs : path.dirname(abs))
  }
  const acc = {}
  let findings = []
  for (const f of files) {
    const rel = path.relative(cwd, f).split(path.sep).join("/") || path.basename(f)
    findings.push(...scanSource(rel, fs.readFileSync(f, "utf8"), cfg, acc))
  }
  findings.push(...projectFindings(acc, cfg))
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule))
  const score = findings.reduce((s, f) => s + f.weight, 0)
  const byRule = {}
  for (const f of findings) byRule[f.rule] = (byRule[f.rule] ?? 0) + f.weight
  const verdict = score === 0 ? "clean" : score <= cfg.threshold ? "some tells" : "slop"
  return { files: files.length, score, threshold: cfg.threshold, verdict, byRule, findings, config: cfg.source }
}

// ---------------------------------------------------------------- CLI

function parseArgs(argv) {
  const o = { paths: [], json: false, strict: false, quiet: false, threshold: null, config: null, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--json") o.json = true
    else if (a === "--strict") o.strict = true
    else if (a === "--quiet") o.quiet = true
    else if (a === "--help" || a === "-h") o.help = true
    else if (a === "--threshold") o.threshold = Number(argv[++i])
    else if (a.startsWith("--threshold=")) o.threshold = Number(a.split("=")[1])
    else if (a === "--config") o.config = argv[++i]
    else if (a.startsWith("--config=")) o.config = a.split("=")[1]
    else if (a.startsWith("--")) throw new Error(`unknown flag ${a}`)
    else o.paths.push(a)
  }
  if (o.threshold !== null && !Number.isFinite(o.threshold)) throw new Error("--threshold needs a number")
  return o
}

function main() {
  let o
  try { o = parseArgs(process.argv.slice(2)) } catch (e) { console.error(`slop-scan: ${e.message}`); process.exit(2) }
  if (o.help) {
    console.log("Usage: node slop-scan.mjs [paths...] [--json] [--strict] [--threshold N] [--config .slopscanrc.json] [--quiet]")
    return
  }
  const paths = o.paths.length ? o.paths : ["."]
  for (const p of paths) if (!fs.existsSync(p)) { console.error(`slop-scan: no such path ${p}`); process.exit(2) }
  const first = path.resolve(paths[0])
  const firstDir = fs.statSync(first).isDirectory() ? first : path.dirname(first)
  let cfg
  try { cfg = loadConfig(o.config, [process.cwd(), firstDir]) } catch (e) { console.error(`slop-scan: ${e.message}`); process.exit(2) }
  if (o.threshold !== null) cfg.threshold = o.threshold
  const r = scan(paths, cfg)
  if (o.json) console.log(JSON.stringify(r, null, 2))
  else {
    console.log(`ui-taste slop-scan: ${r.files} file(s) scanned${r.config ? ` (config ${path.relative(process.cwd(), r.config) || r.config})` : ""}`)
    if (!o.quiet) for (const f of r.findings) {
      console.log(`\n  ${f.file}:${f.line}  [${f.rule}] +${f.weight}  ${f.message}`)
      if (f.excerpt) console.log(`    > ${f.excerpt}`)
      if (f.locations && f.locations.length > 1) console.log(`    at ${f.locations.join(", ")}`)
      console.log(`    fix: ${f.fix}`)
    }
    const top = Object.entries(r.byRule).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v}`).join(", ")
    console.log(`\nSlop score: ${r.score} (threshold ${r.threshold}) -> ${r.verdict}${top ? `  [${top}]` : ""}`)
    console.log("A clean scan is necessary, not sufficient: still do the screenshot critique (SKILL.md section 6).")
  }
  if (o.strict && r.score > r.threshold) process.exit(1)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
