import { StreamLanguage, type StreamParser } from "@codemirror/language";
import type { Extension } from "@codemirror/state";

/** A language for the status bar, and a loader so each grammar is its own chunk. */
export interface LanguageInfo {
  name: string;
  load: () => Promise<Extension>;
}


const js = (opts: { jsx?: boolean; typescript?: boolean }) => () => import("@codemirror/lang-javascript").then((m) => m.javascript(opts));
const stream = (loader: () => Promise<StreamParser<unknown>>) => () => loader().then((mode) => StreamLanguage.define(mode));

const LANGS: Record<string, LanguageInfo> = {
  ts: { name: "TypeScript", load: js({ typescript: true }) },
  tsx: { name: "TypeScript JSX", load: js({ typescript: true, jsx: true }) },
  js: { name: "JavaScript", load: js({}) },
  jsx: { name: "JavaScript JSX", load: js({ jsx: true }) },
  json: { name: "JSON", load: () => import("@codemirror/lang-json").then((m) => m.json()) },
  css: { name: "CSS", load: () => import("@codemirror/lang-css").then((m) => m.css()) },
  html: { name: "HTML", load: () => import("@codemirror/lang-html").then((m) => m.html()) },
  md: { name: "Markdown", load: () => import("@codemirror/lang-markdown").then((m) => m.markdown()) },
  py: { name: "Python", load: () => import("@codemirror/lang-python").then((m) => m.python()) },
  rs: { name: "Rust", load: () => import("@codemirror/lang-rust").then((m) => m.rust()) },
  go: { name: "Go", load: () => import("@codemirror/lang-go").then((m) => m.go()) },
  yaml: { name: "YAML", load: () => import("@codemirror/lang-yaml").then((m) => m.yaml()) },
  sql: { name: "SQL", load: () => import("@codemirror/lang-sql").then((m) => m.sql()) },
  xml: { name: "XML", load: () => import("@codemirror/lang-xml").then((m) => m.xml()) },
  sh: { name: "Shell", load: stream(() => import("@codemirror/legacy-modes/mode/shell").then((m) => m.shell)) },
  toml: { name: "TOML", load: stream(() => import("@codemirror/legacy-modes/mode/toml").then((m) => m.toml)) },
  rb: { name: "Ruby", load: stream(() => import("@codemirror/legacy-modes/mode/ruby").then((m) => m.ruby)) },
  swift: { name: "Swift", load: stream(() => import("@codemirror/legacy-modes/mode/swift").then((m) => m.swift)) },
  kt: { name: "Kotlin", load: stream(() => import("@codemirror/legacy-modes/mode/clike").then((m) => m.kotlin)) },
  java: { name: "Java", load: stream(() => import("@codemirror/legacy-modes/mode/clike").then((m) => m.java)) },
  c: { name: "C", load: stream(() => import("@codemirror/legacy-modes/mode/clike").then((m) => m.c)) },
  cpp: { name: "C++", load: stream(() => import("@codemirror/legacy-modes/mode/clike").then((m) => m.cpp)) },
  lua: { name: "Lua", load: stream(() => import("@codemirror/legacy-modes/mode/lua").then((m) => m.lua)) },
  dockerfile: { name: "Dockerfile", load: stream(() => import("@codemirror/legacy-modes/mode/dockerfile").then((m) => m.dockerFile)) },
};

const ALIASES: Record<string, string> = {
  mts: "ts", cts: "ts", mjs: "js", cjs: "js", jsonc: "json", json5: "json", scss: "css", less: "css", htm: "html", svg: "xml", plist: "xml",
  markdown: "md", mdx: "md", yml: "yaml", bash: "sh", zsh: "sh", fish: "sh", kts: "kt", h: "c", hpp: "cpp", cc: "cpp", cxx: "cpp", m: "c", vue: "html", svelte: "html", astro: "html",
};
const BY_NAME: Record<string, string> = { dockerfile: "dockerfile", makefile: "sh", ".zshrc": "sh", ".bashrc": "sh", ".gitignore": "sh", gemfile: "rb", rakefile: "rb" };

/** The language for a file path, or null for plain text. */
export function languageFor(path: string): LanguageInfo | null {
  const base = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  const byName = BY_NAME[base];
  if (byName) return LANGS[byName] ?? null;
  const dot = base.lastIndexOf(".");
  if (dot < 0) return null;
  const ext = base.slice(dot + 1);
  return LANGS[ALIASES[ext] ?? ext] ?? null;
}
