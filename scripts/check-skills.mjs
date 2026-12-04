#!/usr/bin/env node
// Validates every skill in skills/*/SKILL.md (zero dependencies).
//   node scripts/check-skills.mjs [--root <repo>] [--json]
// Checks: frontmatter present; name == folder (lowercase-hyphen); description starts with "Use ",
// <= 1024 chars, carries no workflow summary ("Gives ..."), warns above 500 chars; SKILL.md under
// 20,000 bytes; the router SKILL.md at most 600 words; no leftover `playbooks/` paths; `../<skill>/`
// links resolve to existing folders; the routing table (superskill/references/routing.md) names
// every skill and no unknown ones; dispatch files (agents/*.md, skills/superskill/prompts/*.md)
// name no `x/y.md` path that does not resolve and do not say "playbook".
import fs from "node:fs";
import path from "node:path";

const MAX_DESCRIPTION = 1024;
const WARN_DESCRIPTION = 500;
const MAX_SKILL_BYTES = 20000;
const MAX_ROUTER_WORDS = 600;
const WORKFLOW_RE = /\bGives\b|\bgives the\b/;
const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ROUTER = "superskill";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const root = path.resolve(opt("--root") ?? process.cwd());
const skillsDir = path.join(root, "skills");

function parseFrontmatter(text) {
  if (!text.startsWith("---\n")) return null;
  const end = text.indexOf("\n---", 4);
  if (end < 0) return null;
  const fields = {};
  for (const line of text.slice(4, end).split("\n")) {
    const m = line.match(/^([a-z_]+):\s*(.*)$/);
    if (m) fields[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return fields;
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : walk(p);
    return e.name.endsWith(".md") ? [p] : [];
  });
}

const skills = fs.readdirSync(skillsDir, { withFileTypes: true })
  .filter((e) => e.isDirectory() && fs.existsSync(path.join(skillsDir, e.name, "SKILL.md")))
  .map((e) => e.name)
  .sort();
const known = new Set(skills);
const errors = [];
const warnings = [];
const err = (file, msg) => errors.push({ file: path.relative(root, file), msg });
const warn = (file, msg) => warnings.push({ file: path.relative(root, file), msg });

for (const name of skills) {
  const file = path.join(skillsDir, name, "SKILL.md");
  const raw = fs.readFileSync(file, "utf8");
  const fm = parseFrontmatter(raw);
  const bytes = Buffer.byteLength(raw, "utf8");
  if (bytes >= MAX_SKILL_BYTES) err(file, `SKILL.md is ${bytes} bytes (limit < ${MAX_SKILL_BYTES}; move depth to references/)`);
  if (name === ROUTER) {
    const words = raw.split(/\s+/).filter(Boolean).length;
    if (words > MAX_ROUTER_WORDS) err(file, `router is ${words} words (> ${MAX_ROUTER_WORDS}); it is injected every session`);
  }
  if (!fm) { err(file, "missing or malformed frontmatter"); continue; }
  if (!NAME_RE.test(name)) err(file, `folder name "${name}" is not lowercase-hyphen`);
  if (fm.name !== name) err(file, `name "${fm.name}" must equal folder "${name}"`);
  if (!fm.description) err(file, "missing description");
  else {
    if (!fm.description.startsWith("Use ")) err(file, 'description must start with "Use " (when to use)');
    if (fm.description.length > MAX_DESCRIPTION) err(file, `description is ${fm.description.length} chars (> ${MAX_DESCRIPTION})`);
    else if (fm.description.length > WARN_DESCRIPTION) warn(file, `description is ${fm.description.length} chars (> ${WARN_DESCRIPTION}; aim for <= 300)`);
    const wf = fm.description.match(WORKFLOW_RE);
    if (wf) err(file, `description summarizes the workflow ("${wf[0]} ..."); keep triggers and symptoms only`);
  }
}

for (const name of skills) {
  for (const file of walk(path.join(skillsDir, name))) {
    const text = fs.readFileSync(file, "utf8");
    if (/(^|[^\w.-])playbooks\/[a-z]/m.test(text)) err(file, "leftover `playbooks/` path (use skill names)");
    for (const m of text.matchAll(/\.\.\/([a-z0-9-]+)\/(?:SKILL\.md|references\/|scripts\/|templates\/|prompts\/|examples\/)/g)) {
      if (!known.has(m[1])) {
        err(file, `link to unknown sibling skill "../${m[1]}/"`);
      }
    }
  }
}

// The routing table lives in the router's references; descriptions are the primary router.
const routing = path.join(skillsDir, ROUTER, "references", "routing.md");
const NOT_SKILLS = new Set(["superskill-frontend", "superskill-backend", "superskill-marketing", "superskill-reviewer", "show-artifact"]);
if (!fs.existsSync(routing)) err(routing, "missing routing table");
else {
  const text = fs.readFileSync(routing, "utf8");
  for (const name of skills) {
    if (name !== ROUTER && !text.includes(`\`${name}\``)) err(routing, `routing table does not mention \`${name}\``);
  }
  for (const m of text.matchAll(/`([a-z0-9]+(?:-[a-z0-9]+)+)`/g)) {
    if (!known.has(m[1]) && !NOT_SKILLS.has(m[1])) err(routing, `routing table names \`${m[1]}\` but no skills/${m[1]}/ exists`);
  }
}

// Dispatch files: every agent and subagent prompt is read by a worker that cannot ask where a
// file went. Paths are resolved against the router skill folder (where {{SKILL_DIR}} points),
// the file's own folder, skills/ and the repository root. User-project paths and placeholders pass.
const routerDir = path.join(skillsDir, ROUTER);
const dispatchFiles = [
  ...listMd(path.join(root, "agents")),
  ...listMd(path.join(routerDir, "prompts")),
];
const PATH_RE = /(?<![A-Za-z0-9_.{}$<>*@\/-])((?:[A-Za-z0-9_.{}$<>*@-]+\/)+[A-Za-z0-9_.{}$<>*@-]*\.md)\b/g;
for (const file of dispatchFiles) {
  const text = fs.readFileSync(file, "utf8");
  for (const m of text.matchAll(/\bplaybooks?\b/gi)) err(file, `says "${m[0]}" at line ${lineOf(text, m.index)}; name the skill instead`);
  for (const m of text.matchAll(PATH_RE)) {
    const ref = m[1];
    if (/(^|\/)docs\/superskill\//.test(ref) || /^\.superskill\//.test(ref)) continue;
    const p = ref.replace(/^\{\{SKILL_DIR\}\}\//, "").replace(/^\$\{CLAUDE_PLUGIN_ROOT\}\/skills\/superskill\//, "");
    if (/[<>*{}$@]/.test(p)) continue; // placeholder
    const bases = [routerDir, path.dirname(file), skillsDir, root];
    if (!bases.some((b) => fs.existsSync(path.resolve(b, p)))) {
      err(file, `line ${lineOf(text, m.index)}: \`${ref}\` does not resolve (relative to skills/${ROUTER}/, the file, skills/ or the repo root)`);
    }
  }
}

function listMd(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => n.endsWith(".md")).sort().map((n) => path.join(dir, n));
}
function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

if (flag("--json")) console.log(JSON.stringify({ skills, errors, warnings }, null, 2));
else {
  console.log(`superskill check-skills: ${skills.length} skill(s), ${dispatchFiles.length} dispatch file(s)`);
  for (const w of warnings) console.log(`  warning ${w.file}: ${w.msg}`);
  for (const e of errors) console.log(`  ${e.file}: ${e.msg}`);
  console.log(errors.length ? `${errors.length} problem(s)` : "ok");
}
process.exit(errors.length ? 1 : 0);
