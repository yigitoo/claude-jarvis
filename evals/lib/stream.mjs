// Parser for `claude -p --output-format stream-json --verbose` transcripts. Zero dependencies.
//
// One JSON object per line. The parts we use:
//   {type:"system", subtype:"init", model, skills:[...], plugins:[{name,path}], tools:[...]}
//   {type:"assistant", parent_tool_use_id, message:{content:[{type:"text"|"tool_use", name, input}]}}
//   {type:"user", message:{content:[{type:"tool_result", content, is_error}]}}
//   {type:"result", subtype, result, total_cost_usd, num_turns, usage, is_error}
// parent_tool_use_id is null on the main thread and set inside a subagent.

/** Tools that do not count as "acting" before the first Skill call (planning is fine). */
export const NON_ACTION_TOOLS = new Set(["Skill", "TodoWrite", "TaskCreate", "TaskUpdate", "TaskList", "TaskGet", "ToolSearch"])

export function parseLines(text) {
  const events = []
  const bad = []
  for (const line of String(text).split("\n")) {
    if (!line.trim()) continue
    try { events.push(JSON.parse(line)) } catch { bad.push(line.slice(0, 200)) }
  }
  return { events, bad }
}

/** Strip an optional plugin namespace: "superskill:code-review" -> "code-review". */
export const bareSkill = (s) => String(s ?? "").split(":").pop()

/**
 * Summarise a transcript. Returns:
 *   init: {model, skills, plugins} | null
 *   toolUses: [{seq, name, input, main}]   in stream order (main = main thread)
 *   skillCalls: [{seq, skill, bare}]        Skill tool calls on the main thread
 *   premature: tool uses on the main thread before the first Skill call, other than NON_ACTION_TOOLS
 *   texts: main-thread assistant text blocks, in order
 *   result: {subtype, text, costUsd, turns, usage, isError} | null
 */
export function summarize(events) {
  let init = null
  const toolUses = []
  const texts = []
  let result = null
  let seq = 0
  for (const e of events) {
    if (e.type === "system" && e.subtype === "init") {
      init = { model: e.model ?? null, skills: e.skills ?? [], plugins: (e.plugins ?? []).map((p) => ({ name: p.name, path: p.path })), tools: e.tools ?? [] }
    } else if (e.type === "assistant" && Array.isArray(e.message?.content)) {
      const main = !e.parent_tool_use_id
      for (const c of e.message.content) {
        if (c.type === "tool_use") toolUses.push({ seq: seq++, name: c.name, input: c.input ?? {}, main })
        else if (c.type === "text" && main && c.text) texts.push(c.text)
      }
    } else if (e.type === "result") {
      result = {
        subtype: e.subtype ?? null,
        text: typeof e.result === "string" ? e.result : "",
        costUsd: typeof e.total_cost_usd === "number" ? e.total_cost_usd : null,
        turns: e.num_turns ?? null,
        usage: e.usage ?? null,
        isError: Boolean(e.is_error),
      }
    }
  }
  const skillCalls = toolUses
    .filter((t) => t.main && t.name === "Skill")
    .map((t) => ({ seq: t.seq, skill: String(t.input.skill ?? t.input.name ?? ""), bare: bareSkill(t.input.skill ?? t.input.name) }))
  const firstSkill = skillCalls.length ? skillCalls[0].seq : Infinity
  const premature = toolUses.filter((t) => t.main && t.seq < firstSkill && !NON_ACTION_TOOLS.has(t.name))
  return { init, toolUses, skillCalls, premature, texts, result }
}

/** Main-thread tool uses (by name) that happen before the first call of `skill` (or all, if never called). */
export function toolsBeforeSkill(summary, skill, names) {
  const hit = summary.skillCalls.find((c) => c.bare === skill)
  const limit = hit ? hit.seq : Infinity
  return summary.toolUses.filter((t) => t.main && t.seq < limit && names.includes(t.name))
}

/** The reviewer's final report: result text, else the last main-thread assistant text. */
export function finalText(summary) {
  if (summary.result?.text?.trim()) return summary.result.text
  return summary.texts.at(-1) ?? ""
}

/** Token usage totals from the result event (input includes cache reads and writes). */
export function usageTotals(summary) {
  const u = summary.result?.usage ?? {}
  return {
    input: u.input_tokens ?? 0,
    cacheRead: u.cache_read_input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
    output: u.output_tokens ?? 0,
  }
}

/**
 * Structured findings the CLI's built-in ReportFindings tool received on the main thread,
 * rendered as one Markdown list item each: "- path:line - short_summary. summary failure_scenario".
 */
export function renderReportedFindings(summary) {
  const items = []
  for (const t of summary.toolUses) {
    if (!t.main || t.name !== "ReportFindings" || !Array.isArray(t.input?.findings)) continue
    for (const f of t.input.findings) {
      const loc = f.file ? `${f.file}${Number.isFinite(f.line) ? `:${f.line}` : ""}` : "(no location)"
      const text = [f.short_summary, f.summary, f.failure_scenario].filter((x) => typeof x === "string" && x.trim()).join(". ").replace(/\s*\n\s*/g, " ")
      items.push(`- ${loc} - ${text}`)
    }
  }
  return items.join("\n")
}

/** What a review trial is scored on: the final report plus any ReportFindings tool findings. */
export function findingsText(summary) {
  const reported = renderReportedFindings(summary)
  return reported ? `${finalText(summary)}\n\n## Findings reported with the ReportFindings tool\n\n${reported}\n` : finalText(summary)
}
