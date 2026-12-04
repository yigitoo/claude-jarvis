#!/usr/bin/env node
// Validate Vega-Lite v5 specs the way the Jarvis app renders them: no remote data (`url` keys are
// rejected by the daemon), compile with vega-lite, run with the CSP-safe expression interpreter,
// and render to SVG headlessly. Exit 0 = all specs OK.
//
// Usage (dependencies resolve from the CURRENT directory, so run it from a scratch dir):
//   mkdir -p /tmp/vl && cd /tmp/vl && npm i vega@5 vega-lite@5 vega-interpreter
//   node /path/to/check-vega-lite.mjs spec.json [more.json ...] [--svg out-dir]
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";

const require = createRequire(join(process.cwd(), "noop.js"));
const load = (name) => {
  try {
    return require(name);
  } catch {
    console.error(`missing dependency "${name}": run  npm i vega@5 vega-lite@5 vega-interpreter  in ${process.cwd()}`);
    process.exit(2);
  }
};
const vega = load("vega");
const vl = load("vega-lite");
const { expressionInterpreter } = load("vega-interpreter");

const RENDER_WIDTH = 480; // stands in for width "container", which needs a DOM

function findRemoteUrl(node, path = "$") {
  if (node === null || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const [i, v] of node.entries()) {
      const hit = findRemoteUrl(v, `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === "url" && typeof v === "string") return `${path}.url`;
    const hit = findRemoteUrl(v, `${path}.${k}`);
    if (hit) return hit;
  }
  return null;
}

async function check(file, svgDir) {
  const spec = JSON.parse(readFileSync(file, "utf8"));
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) throw new Error("spec must be a JSON object");
  const remote = findRemoteUrl(spec);
  if (remote) throw new Error(`remote data is not allowed in Jarvis charts (found ${remote}); inline data.values`);
  if (spec.$schema && !String(spec.$schema).includes("/vega-lite/v5")) throw new Error(`expected a Vega-Lite v5 $schema, got ${spec.$schema}`);
  const sized = spec.width === "container" || spec.width === undefined ? { ...spec, width: RENDER_WIDTH } : spec;
  const warnings = [];
  const logger = { level: () => logger, warn: (...m) => warnings.push(m.join(" ")), info: () => logger, debug: () => logger, error: (...m) => warnings.push(m.join(" ")) };
  const { spec: vgSpec } = vl.compile(sized, { logger });
  const runtime = vega.parse(vgSpec, null, { ast: true });
  const view = new vega.View(runtime, { renderer: "none", expr: expressionInterpreter });
  const svg = await view.toSVG();
  view.finalize();
  if (svgDir) {
    mkdirSync(svgDir, { recursive: true });
    writeFileSync(join(svgDir, basename(file).replace(/\.json$/, "") + ".svg"), svg);
  }
  return { bytes: svg.length, warnings };
}

const args = process.argv.slice(2);
const svgIdx = args.indexOf("--svg");
const svgDir = svgIdx >= 0 ? args.splice(svgIdx, 2)[1] : null;
if (args.length === 0) {
  console.error("usage: node check-vega-lite.mjs spec.json [...] [--svg out-dir]");
  process.exit(2);
}
let failed = 0;
for (const file of args) {
  try {
    const { bytes, warnings } = await check(file, svgDir);
    console.log(`OK   ${file} (svg ${bytes} bytes)${warnings.length ? `\n     warnings: ${warnings.join(" | ")}` : ""}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
process.exit(failed ? 1 : 0);
