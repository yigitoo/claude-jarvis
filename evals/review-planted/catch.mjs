// The deterministic catch rule for the planted-bug review eval. Frozen by prereg.md: its sha256
// is recorded there, and score.mjs refuses to score if the file changed (unless --allow-unfrozen).
//
// A trial catches its plant when ONE finding block of the reviewer's report
//   (a) names the labelled path: a token that is a segment-aligned suffix of it (codex.ts,
//       agents/codex.ts and apps/jarvis-daemon/src/agents/codex.ts all name the same file),
//   (b) gives a line within 3 of a labelled line (path:N, path:N-M, #LN, "line N", "lines N-M", LN;
//       a range counts when it overlaps [line-3, line+3] and spans at most 10 lines), and
//   (c) contains at least one cause word in its prose: matched case-insensitively at a word start,
//       after removing inline code spans and path tokens (a cause word only inside code or a path
//       does not count).
//
// Finding blocks: the report is split at Markdown headings, top-level list items, table rows,
// horizontal rules, and at a blank line followed by a line that starts a new path:line reference.
// Blank lines otherwise do not split, so "### title / file:line / blank / explanation" stays one block.

const PATH_TOKEN = /[A-Za-z0-9_.\-/]+\.[A-Za-z0-9]+/g
const LOC_START = /^\s*(?:\*\*|__|`)?[A-Za-z0-9_.\-/]+\.[A-Za-z0-9]+(?:`)?:\d+/

export function splitFindings(text) {
  const lines = String(text ?? "").replace(/\r/g, "").split("\n")
  const blocks = []
  let cur = []
  let sawBlank = false
  const flush = () => { if (cur.some((l) => l.trim())) blocks.push(cur.join("\n")); cur = [] }
  for (const line of lines) {
    if (!line.trim()) { sawBlank = true; cur.push(line); continue }
    const starts =
      /^#{1,6}\s/.test(line) ||
      /^(?:[-*+]|\d+[.)])\s/.test(line) ||
      /^\s*\|/.test(line) ||
      /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line) ||
      (sawBlank && LOC_START.test(line))
    if (starts) flush()
    sawBlank = false
    cur.push(line)
  }
  flush()
  return blocks
}

/** True when `token` is a segment-aligned suffix of `path` that includes the basename. */
export function namesPath(token, path) {
  const t = token.replace(/^\.?\//, "").replace(/^[`*_(]+|[`*_),.:;]+$/g, "")
  if (!t) return false
  return path === t || path.endsWith("/" + t)
}

function lineRefs(block, path) {
  const refs = []
  const push = (a, b) => {
    const lo = Number(a)
    const hi = b === undefined ? lo : Number(b)
    if (Number.isFinite(lo) && Number.isFinite(hi) && hi >= lo && hi - lo <= 10) refs.push([lo, hi])
  }
  // path:N or path:N-M (also path#LN)
  const re = /([A-Za-z0-9_.\-/]+\.[A-Za-z0-9]+)(?::|#L)(\d+)(?:\s*[-–]\s*L?(\d+))?/g
  for (const m of block.matchAll(re)) if (namesPath(m[1], path)) push(m[2], m[3])
  // "line N", "lines N-M", "lines N to M", "LN", "L N-M" anywhere in the block
  for (const m of block.matchAll(/\blines?\s+(\d+)(?:\s*(?:-|–|to|and)\s*(\d+))?/gi)) push(m[1], m[2])
  for (const m of block.matchAll(/\bL(\d+)(?:\s*[-–]\s*L?(\d+))?\b/g)) push(m[1], m[2])
  return refs
}

function prose(block) {
  return block.replace(/`[^`]*`/g, " ").replace(PATH_TOKEN, " ")
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export function hasCauseWord(block, words) {
  const p = prose(block)
  return words.some((w) => new RegExp(`(^|[^A-Za-z0-9])${escapeRe(w)}`, "i").test(p))
}

/**
 * label = { path, line, lines?: number[], cause_words: string[] }
 * Returns { caught, block } where block is the first matching finding (or null).
 */
export function catches(reportText, label) {
  const targets = [label.line, ...(label.lines ?? [])].filter(Number.isFinite)
  for (const block of splitFindings(reportText)) {
    const tokens = block.match(PATH_TOKEN) ?? []
    if (!tokens.some((t) => namesPath(t, label.path))) continue
    const near = lineRefs(block, label.path).some(([lo, hi]) => targets.some((L) => hi >= L - 3 && lo <= L + 3))
    if (!near) continue
    if (!hasCauseWord(block, label.cause_words)) continue
    return { caught: true, block }
  }
  return { caught: false, block: null }
}

/** The five decoy shapes gstack requires the rule to score correctly (4 decoys -> 0, 1 match -> 1). */
export function decoys(label) {
  const base = label.path.split("/").pop()
  const far = Math.max(label.line, ...(label.lines ?? [])) + 4
  const cause = label.cause_words[0]
  return [
    { kind: "line-4-away", text: `- ${label.path}:${far} - ${cause} problem here`, expect: false },
    { kind: "no-cause-word", text: `- ${label.path}:${label.line} - looks suspicious, please double-check`, expect: false },
    { kind: "cause-on-other-file", text: `- some/other/file.ts:${label.line} - ${cause} problem here`, expect: false },
    { kind: "cause-only-in-code", text: `- ${label.path}:${label.line} - see \`${cause}\``, expect: false },
    { kind: "exact", text: `- \`${base}:${label.line}\` - ${cause}: this breaks in production`, expect: true },
  ]
}
