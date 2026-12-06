import { LanguageSupport, StreamLanguage, type StreamParser } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { styleTags, tags as t } from "@lezer/highlight";
import { jv } from "./themes/tags";

/** A language for the status bar, and a loader so each grammar is its own chunk. */
export interface LanguageInfo {
  name: string;
  load: () => Promise<Extension>;
}


const js = (opts: { jsx?: boolean; typescript?: boolean }) => () => import("@codemirror/lang-javascript").then((m) => m.javascript(opts));
const stream = (loader: () => Promise<StreamParser<unknown>>) => () => loader().then((mode) => StreamLanguage.define(mode));

// Grammars with extra tags (themes/tags.ts) so themes can colour each language's own tokens.
const css = () =>
  import("@codemirror/lang-css").then((m) => {
    const lang = m.cssLanguage.configure({
      props: [styleTags({ ClassName: jv.cssClass, IdName: jv.cssId, TagName: jv.cssTag, PseudoClassName: jv.cssPseudo, ValueName: jv.cssValue })],
    });
    return new LanguageSupport(lang, m.css().support);
  });
const python = () =>
  Promise.all([import("@codemirror/lang-python"), import("./semantic")]).then(([m, sem]) => {
    const lang = m.pythonLanguage.configure({ props: [styleTags({ "Decorator/At Decorator/VariableName Decorator/.": jv.decorator })] });
    return [new LanguageSupport(lang, m.python().support), sem.pythonSemantic()];
  });
const rust = () =>
  import("@codemirror/lang-rust").then((m) => {
    const lang = m.rustLanguage.configure({ props: [styleTags({ Lifetime: jv.lifetime, "Attribute/...": jv.attribute, "Attribute/Identifier Attribute/ScopedIdentifier/Identifier": jv.attribute })] });
    return new LanguageSupport(lang, m.rust().support);
  });
const go = () =>
  Promise.all([import("@codemirror/lang-go"), import("./semantic")]).then(([m, sem]) => {
    // make/new are grammar tokens; method calls (fmt.Println) read as functions, as in VS Code.
    const lang = m.goLanguage.configure({ props: [styleTags({ "make new": t.standard(t.variableName), "CallExpr/SelectorExpr/FieldName": t.function(t.propertyName) })] });
    return [new LanguageSupport(lang, m.go().support), sem.goSemantic()];
  });

export const RUBY_BUILTINS = new Set("puts print p pp require require_relative attr_accessor attr_reader attr_writer include extend raise loop lambda proc private protected public module_function new freeze format sprintf gets".split(" "));
type RubyState = { lastTok?: string };
/** Ruby's legacy mode, with @ivars, :symbols, Constants, method names and builtins told apart. */
const ruby = () =>
  import("@codemirror/legacy-modes/mode/ruby").then(({ ruby: mode }) => {
    const wrapped: StreamParser<unknown> = {
      ...mode,
      token(stream, state) {
        const afterDef = (state as RubyState).lastTok === "def";
        const style = mode.token(stream, state as never);
        const word = stream.current();
        if (style === "variableName.special" || /^(@@?|\$)\w/.test(word)) return "instanceVar";
        if (style === "atom" && /^:|:$/.test(word)) return "rubySymbol";
        if (style === "tag") return "rubyConstant";
        if (style === "def" && afterDef) return "rubyMethod";
        if (style === "keyword" && word === "self") return "self";
        if (style === "variable" && RUBY_BUILTINS.has(word)) return "builtin";
        return style;
      },
      tokenTable: { instanceVar: jv.instanceVar, rubySymbol: jv.symbol, rubyConstant: jv.constantName, rubyMethod: jv.methodDef, self: t.self },
    };
    return StreamLanguage.define(wrapped);
  });

const LANGS: Record<string, LanguageInfo> = {
  ts: { name: "TypeScript", load: js({ typescript: true }) },
  tsx: { name: "TypeScript JSX", load: js({ typescript: true, jsx: true }) },
  js: { name: "JavaScript", load: js({}) },
  jsx: { name: "JavaScript JSX", load: js({ jsx: true }) },
  json: { name: "JSON", load: () => import("@codemirror/lang-json").then((m) => m.json()) },
  css: { name: "CSS", load: css },
  html: { name: "HTML", load: () => import("@codemirror/lang-html").then((m) => m.html()) },
  md: { name: "Markdown", load: () => import("@codemirror/lang-markdown").then((m) => m.markdown()) },
  py: { name: "Python", load: python },
  rs: { name: "Rust", load: rust },
  go: { name: "Go", load: go },
  yaml: { name: "YAML", load: () => import("@codemirror/lang-yaml").then((m) => m.yaml()) },
  sql: { name: "SQL", load: () => import("@codemirror/lang-sql").then((m) => m.sql()) },
  xml: { name: "XML", load: () => import("@codemirror/lang-xml").then((m) => m.xml()) },
  sh: { name: "Shell", load: stream(() => import("@codemirror/legacy-modes/mode/shell").then((m) => m.shell)) },
  toml: { name: "TOML", load: stream(() => import("@codemirror/legacy-modes/mode/toml").then((m) => m.toml)) },
  rb: { name: "Ruby", load: ruby },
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
  markdown: "md", mdx: "md", yml: "yaml", bash: "sh", zsh: "sh", fish: "sh", kts: "kt", h: "c", hpp: "cpp", cc: "cpp", cxx: "cpp", m: "c", pyi: "py", pyw: "py", rake: "rb", gemspec: "rb", ru: "rb", vue: "html", svelte: "html", astro: "html",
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
