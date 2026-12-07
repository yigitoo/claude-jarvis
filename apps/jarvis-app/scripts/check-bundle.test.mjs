import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBundle } from "./check-bundle.mjs";

function dist(files, entry = Object.keys(files).find((f) => f.startsWith("index-"))) {
  const dir = mkdtempSync(join(tmpdir(), "jarvis-bundle-"));
  mkdirSync(join(dir, "assets"));
  if (entry) writeFileSync(join(dir, "index.html"), `<script type="module" crossorigin src="/assets/${entry}"></script>`);
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, "assets", name), body);
  return dir;
}

const budget = { mainKb: 10, forbidden: ["EditorView", "codemirror-vim"] };

test("a small main chunk without forbidden code passes", () => {
  assert.deepEqual(checkBundle(dist({ "index-a1.js": "console.log(1)", "CodeScreen-b2.js": "class EditorView{}" }), budget), []);
});

test("a main chunk over budget is reported with its size", () => {
  const problems = checkBundle(dist({ "index-a1.js": "x".repeat(11 * 1024) }), budget);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /index-a1\.js is 11 kB, budget 10 kB/);
});

test("forbidden code in the main chunk is reported", () => {
  const problems = checkBundle(dist({ "index-a1.js": "class EditorView{}" }), budget);
  assert.deepEqual(problems, ["index-a1.js contains EditorView (it belongs in a lazy chunk)"]);
});

test("a missing main chunk is reported", () => {
  assert.deepEqual(checkBundle(dist({ "other.js": "" }), budget), ["no entry script in index.html"]);
});

test("the entry comes from index.html, not from a lazy chunk that happens to be named index-*", () => {
  const dir = dist({ "main-a1.js": "console.log(1)", "index-lazy.js": "class EditorView{}" }, "main-a1.js");
  assert.deepEqual(checkBundle(dir, budget), []);
});
