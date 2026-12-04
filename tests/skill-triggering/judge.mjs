// Deterministic verdict for one triggering run. Pure function of (case, stream summary).
import { toolsBeforeSkill } from "../../evals/lib/stream.mjs"

/**
 * Returns { pass, reasons[], called[], premature[], infra }
 *   pass     - every assertion of the case held
 *   called   - bare skill names called on the main thread, in order
 *   premature- action tools used before the first Skill call (reported, fails only via noToolsBefore)
 *   infra    - the run never started a model turn (auth, crash): not a behaviour result
 */
export function judge(c, summary) {
  const called = summary.skillCalls.map((s) => s.bare)
  const reasons = []
  const infra = !summary.init || (!summary.result && summary.toolUses.length === 0 && summary.texts.length === 0)
  const expect = c.expect ?? []
  if (expect.length && !expect.some((s) => called.includes(s))) reasons.push(`expected one of [${expect.join(", ")}], called [${called.join(", ") || "none"}]`)
  for (const s of c.forbid ?? []) if (called.includes(s)) reasons.push(`forbidden skill ${s} was called`)
  if (c.noToolsBefore) {
    const early = toolsBeforeSkill(summary, c.noToolsBefore.skill, c.noToolsBefore.tools)
    if (early.length) reasons.push(`${early.map((t) => t.name).join(", ")} ran before ${c.noToolsBefore.skill}`)
  }
  if (infra) reasons.unshift("infra: no model turn (auth or crash)")
  return {
    pass: !infra && reasons.length === 0,
    reasons,
    called,
    premature: summary.premature.map((t) => t.name),
    infra,
  }
}
