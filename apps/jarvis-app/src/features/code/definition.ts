/**
 * Go to definition without a language server: a heuristic for TS/JS, Python, Go, Ruby and Rust.
 * In order: a module path under the cursor opens that file; an imported name opens its module at
 * the export; a name declared in this file jumps there; otherwise the workspace is searched for a
 * declaration. Pure functions here; definitionPlugin.ts wires them to the editor.
 */

export type LangFamily = "js" | "py" | "go" | "rb" | "rs";

const FAMILY: Record<string, LangFamily> = {
  ts: "js", tsx: "js", mts: "js", cts: "js", js: "js", jsx: "js", mjs: "js", cjs: "js", vue: "js", svelte: "js", astro: "js",
  py: "py", pyi: "py", pyw: "py",
  go: "go",
  rb: "rb", rake: "rb", gemspec: "rb", ru: "rb",
  rs: "rs",
};

export function familyOf(path: string): LangFamily | null {
  const base = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  if (base === "gemfile" || base === "rakefile") return "rb";
  const dot = base.lastIndexOf(".");
  return dot < 0 ? null : (FAMILY[base.slice(dot + 1)] ?? null);
}

export interface Target {
  path: string;
  /** 1-based. */
  line: number;
  /** 0-based column of the name on that line. */
  col: number;
  /** The line's text, for the picker. */
  preview?: string;
}

/** The identifier around a position, with its range. */
export function wordAt(text: string, pos: number): { word: string; from: number; to: number } | null {
  const isWord = (c: string | undefined) => !!c && /[\w$]/.test(c);
  let from = pos;
  let to = pos;
  while (from > 0 && isWord(text[from - 1])) from--;
  while (to < text.length && isWord(text[to])) to++;
  if (from === to) return null;
  const word = text.slice(from, to);
  if (/^\d/.test(word)) return null;
  return { word, from, to };
}

/** A module specifier string under the cursor in an import/require/from line, with its range. */
export function moduleStringAt(lineText: string, col: number): { spec: string; from: number; to: number } | null {
  if (!/\b(import|from|require|export|use|mod)\b/.test(lineText)) return null;
  const re = /(["'])([^"'\n]+)\1/g;
  for (const m of lineText.matchAll(re)) {
    const from = m.index!;
    const to = from + m[0].length;
    if (col >= from && col <= to) return { spec: m[2]!, from, to };
  }
  // Python: from .pkg.mod import x  (the dotted name after "from")
  const py = /^\s*from\s+(\.*[\w.]*)\s+import\b/.exec(lineText);
  if (py && py[1]) {
    const from = lineText.indexOf(py[1]);
    const to = from + py[1].length;
    if (col >= from && col <= to) return { spec: py[1], from, to };
  }
  return null;
}

const dirname = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");

/** Joins a relative path onto a directory, folding "." and "..". */
export function joinPath(dir: string, rel: string): string {
  const out = dir ? dir.split("/") : [];
  for (const part of rel.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

const JS_EXTS = [".ts", ".tsx", ".d.ts", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"];

/**
 * The workspace file a module specifier points at, or null. Relative specifiers try the bare
 * path, each extension, a .js written for a .ts file, then index files. Bare specifiers
 * ("@scope/pkg") look for a workspace package of that name's src/index or index.
 */
export function resolveModule(fromPath: string, spec: string, paths: ReadonlySet<string>, family: LangFamily | null = familyOf(fromPath)): string | null {
  const has = (p: string) => (paths.has(p) ? p : null);
  if (family === "py") {
    const dots = /^\.*/.exec(spec)![0].length;
    let dir = dirname(fromPath);
    for (let i = 1; i < dots; i++) dir = dirname(dir);
    const rest = spec.slice(dots).replace(/\./g, "/");
    const base = dots ? joinPath(dir, rest) : rest;
    for (const c of [`${base}.py`, `${base}/__init__.py`, `${base}.pyi`]) if (has(c)) return c;
    // Absolute module: look for it anywhere (a src/ layout).
    if (!dots) for (const p of paths) if (p.endsWith(`/${rest}.py`) || p.endsWith(`/${rest}/__init__.py`)) return p;
    return null;
  }
  if (family === "rb") {
    const base = spec.startsWith(".") ? joinPath(dirname(fromPath), spec) : spec;
    for (const c of [base, `${base}.rb`]) if (has(c)) return c;
    for (const p of paths) if (p.endsWith(`/${spec}.rb`) || p.endsWith(`lib/${spec}.rb`)) return p;
    return null;
  }
  if (family === "rs" || family === "go") return null;
  if (spec.startsWith(".") || spec.startsWith("/")) {
    const base = spec.startsWith("/") ? spec.slice(1) : joinPath(dirname(fromPath), spec);
    const stripped = base.replace(/\.(m|c)?js$/, "").replace(/\.jsx$/, "");
    const tries = [base, ...JS_EXTS.map((e) => stripped + e), ...JS_EXTS.map((e) => `${stripped}/index${e}`)];
    for (const c of tries) if (has(c)) return c;
    return null;
  }
  // A package in this workspace: "@superskill/protocol" -> packages/protocol/src/index.ts
  const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]!;
  const short = name.split("/").pop()!;
  const sub = spec.slice(name.length).replace(/^\//, "");
  const roots = [...paths].filter((p) => p.endsWith(`/${short}/package.json`) || p === `${short}/package.json`).map(dirname);
  for (const root of roots) {
    const base = sub ? `${root}/src/${sub}` : `${root}/src/index`;
    for (const e of JS_EXTS) if (has(base + e)) return base + e;
    const alt = sub ? `${root}/${sub}` : `${root}/index`;
    for (const e of JS_EXTS) if (has(alt + e)) return alt + e;
  }
  return null;
}

/** Where an imported name comes from: the module and the name it has there (`a as b` -> a). */
export function importOf(text: string, name: string, family: LangFamily): { spec: string; imported: string } | null {
  if (family === "js") {
    for (const m of text.matchAll(/(?:import|export)\s+(?:type\s+)?([\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
      if (m[1] && m[1].replace(/[\s,]/g, "") === name) return { spec: m[3]!, imported: "default" };
      for (const part of m[2]!.split(",")) {
        const [orig, alias] = part.replace(/^\s*type\s+/, "").trim().split(/\s+as\s+/);
        if ((alias ?? orig) === name && orig) return { spec: m[3]!, imported: orig };
      }
    }
    for (const m of text.matchAll(/import\s+(?:type\s+)?([\w$]+)\s*(?:,\s*\{[^}]*\})?\s*from\s*["']([^"']+)["']/g)) if (m[1] === name) return { spec: m[2]!, imported: "default" };
    for (const m of text.matchAll(/import\s+\*\s+as\s+([\w$]+)\s+from\s*["']([^"']+)["']/g)) if (m[1] === name) return { spec: m[2]!, imported: "*" };
    for (const m of text.matchAll(/(?:const|let|var)\s*\{([^}]*)\}\s*=\s*require\(\s*["']([^"']+)["']\s*\)/g)) {
      for (const part of m[1]!.split(",")) {
        const [orig, alias] = part.trim().split(/\s*:\s*/);
        if ((alias ?? orig) === name && orig) return { spec: m[2]!, imported: orig };
      }
    }
    for (const m of text.matchAll(/(?:const|let|var)\s+([\w$]+)\s*=\s*require\(\s*["']([^"']+)["']\s*\)/g)) if (m[1] === name) return { spec: m[2]!, imported: "*" };
    return null;
  }
  if (family === "py") {
    for (const m of text.matchAll(/^\s*from\s+(\.*[\w.]*)\s+import\s+\(?([^)\n]*(?:\n[^)\n]*)*?)\)?\s*$/gm)) {
      for (const part of m[2]!.split(",")) {
        const [orig, alias] = part.trim().split(/\s+as\s+/);
        if ((alias ?? orig) === name && orig) return { spec: m[1]!, imported: orig };
      }
    }
    for (const m of text.matchAll(/^\s*import\s+([\w.]+)(?:\s+as\s+(\w+))?/gm)) if ((m[2] ?? m[1]!.split(".")[0]) === name) return { spec: m[1]!, imported: "*" };
  }
  return null;
}

const esc = (s: string) => s.replace(/[$]/g, "\\$");

/** Line patterns that declare `name`, per language. `local` adds block-level ones (let, params of loops). */
function declPatterns(name: string, family: LangFamily, local: boolean): RegExp[] {
  const n = esc(name);
  switch (family) {
    case "js":
      return [
        new RegExp(`^\\s*(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:abstract\\s+)?(?:async\\s+)?(?:function\\*?|class|interface|type|enum|namespace|module)\\s+${n}\\b`),
        new RegExp(`^\\s*(?:export\\s+)?(?:declare\\s+)?(?:const|let|var)\\s+${n}\\b`),
        ...(local
          ? [
              new RegExp(`\\b(?:const|let|var)\\s+${n}\\b`),
              new RegExp(`\\b(?:const|let|var)\\s*[{[][^=]*\\b${n}\\b[^=]*[}\\]]\\s*=`),
              new RegExp(`^\\s*(?:(?:public|private|protected|static|readonly|async|override|get|set)\\s+)*#?${n}\\s*(?:\\(|[?!]?:|=)`),
            ]
          : []),
      ];
    case "py":
      return [new RegExp(`^\\s*(?:async\\s+)?def\\s+${n}\\b`), new RegExp(`^\\s*class\\s+${n}\\b`), new RegExp(`^${local ? "\\s*" : ""}${n}\\s*(?::[^=\\n]+)?=(?!=)`)];
    case "go":
      return [
        new RegExp(`^\\s*func\\s+(?:\\([^)]*\\)\\s*)?${n}\\b`),
        new RegExp(`^\\s*type\\s+${n}\\b`),
        new RegExp(`^\\s*(?:var|const)\\s+${n}\\b`),
        new RegExp(`^\\s+${n}\\s+(?:=|[\\w*\\[])`),
        ...(local ? [new RegExp(`\\b${n}\\s*:=`)] : []),
      ];
    case "rb":
      return [new RegExp(`^\\s*def\\s+(?:self\\.)?${n}[?!=]?(?=[\\s(;]|$)`), new RegExp(`^\\s*(?:class|module)\\s+(?:[\\w:]*::)?${n}\\b`), new RegExp(`^\\s*${n}\\s*=(?!=)`), new RegExp(`attr_(?:accessor|reader|writer)\\b.*:${n}\\b`)];
    case "rs":
      return [
        new RegExp(`^\\s*(?:pub(?:\\([^)]*\\))?\\s+)?(?:(?:async|const|unsafe|extern\\s+"[^"]*")\\s+)*(?:fn|struct|enum|trait|type|const|static|mod|union)\\s+${n}\\b`),
        new RegExp(`^\\s*macro_rules!\\s*${n}\\b`),
        ...(local ? [new RegExp(`\\blet\\s+(?:mut\\s+)?${n}\\b`)] : []),
      ];
  }
}

/** Lines (1-based) that declare `name` in a file's text. */
export function findDeclarations(text: string, name: string, family: LangFamily, opts: { local?: boolean; exportedOnly?: boolean } = {}): { line: number; col: number; preview: string }[] {
  const pats = declPatterns(name, family, !!opts.local);
  const out: { line: number; col: number; preview: string }[] = [];
  const lines = text.split("\n");
  const nameRe = new RegExp(`(?<![\\w$])${esc(name)}(?![\\w$])`);
  lines.forEach((l, i) => {
    if (l.length > 400) return;
    if (opts.exportedOnly && family === "js" && !/^\s*export\b/.test(l)) return;
    if (opts.exportedOnly && family === "rs" && !/^\s*pub\b/.test(l)) return;
    if (pats.some((p) => p.test(l))) {
      // Point at the name, skipping keywords that might contain it.
      const m = nameRe.exec(l.replace(/^(\s*)(?:export|default|declare|async|function|class|const|let|var|type|interface|def|func|fn|pub|struct|enum|trait)\b/g, (s) => " ".repeat(s.length)));
      out.push({ line: i + 1, col: m ? m.index : l.search(/\S/), preview: l.trim() });
    }
  });
  return out;
}

/** Modules a JS/TS file re-exports from (`export * from`, `export { x } from`) that could hold `name`. */
export function reexportsOf(text: string, name: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/export\s+\*\s+(?:as\s+[\w$]+\s+)?from\s*["']([^"']+)["']/g)) out.push(m[1]!);
  for (const m of text.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    if (m[1]!.split(",").some((p) => p.trim().split(/\s+as\s+/).pop() === name)) out.unshift(m[2]!);
  }
  return out;
}

/** The declaration in this file closest above the click (else the first one), or null. */
export function localDeclaration(text: string, name: string, family: LangFamily, clickLine: number): { line: number; col: number } | null {
  const all = findDeclarations(text, name, family, { local: true }).filter((d) => d.line !== clickLine || false);
  if (!all.length) {
    // Clicking the declaration itself: nothing to jump to, but it is the definition.
    const self = findDeclarations(text, name, family, { local: true }).find((d) => d.line === clickLine);
    return self ?? null;
  }
  const above = all.filter((d) => d.line < clickLine);
  return above.length ? above[above.length - 1]! : all[0]!;
}

const SKIP_DIRS = /(^|\/)(node_modules|dist|build|out|target|vendor|\.next|\.venv|venv|__pycache__|coverage|\.git)\//;

/** Workspace files worth searching for a declaration of `name`, most likely first. */
export function searchCandidates(paths: readonly string[], name: string, family: LangFamily, fromPath: string): string[] {
  const lower = name.toLowerCase();
  const snake = name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  const kebab = snake.replace(/_/g, "-");
  const fromDir = dirname(fromPath);
  const score = (p: string) => {
    const base = p.slice(p.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "").toLowerCase();
    let s = 0;
    if (base === lower || base === snake || base === kebab) s += 100;
    else if (base.includes(lower) || base.includes(snake) || base.includes(kebab)) s += 40;
    if (base === "index" || base === "types" || base === "mod" || base === "__init__" || base === "lib") s += 10;
    if (p.startsWith(fromDir + "/")) s += 15;
    if (/(^|\/)(test|tests|__tests__|spec)\//.test(p) || /\.(test|spec)\./.test(p)) s -= 20;
    return s;
  };
  return paths
    .filter((p) => p !== fromPath && familyOf(p) === family && !SKIP_DIRS.test(p) && !p.endsWith(".d.ts.map"))
    .map((p) => [p, score(p)] as const)
    .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
    .map(([p]) => p);
}
