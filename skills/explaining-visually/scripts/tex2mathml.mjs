#!/usr/bin/env node
// Pre-render LaTeX to MathML with KaTeX, for HTML artifacts that cannot load fonts, CSS or scripts
// from the network. Browsers render MathML natively; no KaTeX CSS or fonts are needed.
// Exits non-zero on a LaTeX parse error, so it doubles as a LaTeX validator.
//
// Usage (KaTeX resolves from the CURRENT directory):
//   mkdir -p /tmp/tex && cd /tmp/tex && npm i katex
//   node tex2mathml.mjs '\int_0^1 x^2\,dx = \tfrac13'            # inline MathML to stdout
//   node tex2mathml.mjs --display 'E = mc^2'                     # display (block) math
//   node tex2mathml.mjs --html in.html > out.html                # replace \( ... \) and \[ ... \] in a file
// Only \( \) and \[ \] delimiters are converted in --html mode: dollar signs are left alone (prices!).
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(join(process.cwd(), "noop.js"));
let katex;
try {
  katex = require("katex");
} catch {
  console.error(`missing dependency "katex": run  npm i katex  in ${process.cwd()}`);
  process.exit(2);
}

const render = (tex, displayMode) =>
  katex.renderToString(tex, { output: "mathml", displayMode, throwOnError: true, strict: "warn" });

function convertHtml(src) {
  const pattern = /\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
  return src.replace(pattern, (_m, display, inline) => render((display ?? inline).trim(), display !== undefined));
}

const args = process.argv.slice(2);
try {
  if (args[0] === "--html" && args[1]) {
    process.stdout.write(convertHtml(readFileSync(args[1], "utf8")));
  } else if (args[0] === "--display" && args[1]) {
    process.stdout.write(render(args[1], true) + "\n");
  } else if (args[0]) {
    process.stdout.write(render(args[0], false) + "\n");
  } else {
    console.error("usage: node tex2mathml.mjs [--display] 'latex' | --html file.html");
    process.exit(2);
  }
} catch (err) {
  console.error(`LaTeX error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
