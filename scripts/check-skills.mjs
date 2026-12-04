#!/usr/bin/env node
// Validates every skill in skills/*/SKILL.md (zero dependencies).
//   node scripts/check-skills.mjs [--root <repo>] [--json]
// Checks: frontmatter present; name == folder (lowercase-hyphen); description starts with "Use ",
// <= 1024 chars; no leftover `playbooks/` paths; `../<skill>/` links and backticked skill names
// that look like pack skills resolve to existing folders; the router lists every skill.
import fs from "node:fs";
import path from "node:path";

const MAX_DESCRIPTION = 1024;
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
const err = (file, msg) => errors.push({ file: path.relative(root, file), msg });

for (const name of skills) {
  const file = path.join(skillsDir, name, "SKILL.md");
  const fm = parseFrontmatter(fs.readFileSync(file, "utf8"));
  if (!fm) { err(file, "missing or malformed frontmatter"); continue; }
  if (!NAME_RE.test(name)) err(file, `folder name "${name}" is not lowercase-hyphen`);
  if (fm.name !== name) err(file, `name "${fm.name}" must equal folder "${name}"`);
  if (!fm.description) err(file, "missing description");
  else {
    if (!fm.description.startsWith("Use ")) err(file, 'description must start with "Use " (when to use)');
    if (fm.description.length > MAX_DESCRIPTION) err(file, `description is ${fm.description.length} chars (> ${MAX_DESCRIPTION})`);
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

const router = path.join(skillsDir, ROUTER, "SKILL.md");
if (fs.existsSync(router)) {
  const text = fs.readFileSync(router, "utf8");
  for (const name of skills) {
    if (name !== ROUTER && !text.includes(`\`${name}\``)) err(router, `router does not mention \`${name}\``);
  }
  const named = new Set([...text.matchAll(/`([a-z0-9]+(?:-[a-z0-9]+)+)`/g)].map((m) => m[1]));
  for (const n of named) {
    const m = [null, n];
    const looksLikeSkill = !m[1].includes(".") && /^[a-z]/.test(m[1]);
    if (looksLikeSkill && !known.has(m[1]) && !["superskill-frontend", "superskill-backend", "superskill-marketing", "superskill-reviewer", "show-artifact"].includes(m[1])) {
      err(router, `router names \`${m[1]}\` but no skills/${m[1]}/ exists`);
    }
  }
}

if (flag("--json")) console.log(JSON.stringify({ skills, errors }, null, 2));
else {
  console.log(`superskill check-skills: ${skills.length} skill(s)`);
  for (const e of errors) console.log(`  ${e.file}: ${e.msg}`);
  console.log(errors.length ? `${errors.length} problem(s)` : "ok");
}
process.exit(errors.length ? 1 : 0);
