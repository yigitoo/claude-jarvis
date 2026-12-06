import { Prec, StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin } from "@codemirror/view";
import { api } from "../../shared/api";
import {
  familyOf,
  findDeclarations,
  importOf,
  localDeclaration,
  moduleStringAt,
  reexportsOf,
  resolveModule,
  searchCandidates,
  wordAt,
  type LangFamily,
  type Target,
} from "./definition";
import { docOf } from "./session";

/** What the Code screen does with a result; the dialog's preview editors leave it disabled. */
export const definitionHost: {
  enabled: boolean;
  open: (ws: string, t: Target) => void;
  pick: (ws: string, name: string, targets: Target[]) => void;
  notFound: (name: string) => void;
} = { enabled: false, open: () => {}, pick: () => {}, notFound: () => {} };

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const modHeld = (e: MouseEvent | KeyboardEvent) => (IS_MAC ? e.metaKey : e.ctrlKey);

// ---------- reading the workspace ----------
const PATHS_TTL = 30_000;
const pathsCache = new Map<string, { at: number; paths: string[] }>();
async function workspacePaths(ws: string): Promise<string[]> {
  const hit = pathsCache.get(ws);
  if (hit && Date.now() - hit.at < PATHS_TTL) return hit.paths;
  const r = await api.listWorkspacePaths(ws);
  pathsCache.set(ws, { at: Date.now(), paths: r.paths });
  return r.paths;
}

/** A file's text: the open editor's (unsaved edits included), else read from the computer. */
async function readText(ws: string, path: string): Promise<string | null> {
  const d = docOf(ws, path);
  if (d) return d.state ? d.state.doc.toString() : d.saved;
  try {
    return (await api.readWorkspaceFile(ws, path)).content;
  } catch {
    return null;
  }
}

/** The export of `name` in a module, following re-exports a few levels. */
async function exportIn(ws: string, path: string, name: string, family: LangFamily, paths: ReadonlySet<string>, depth = 0): Promise<Target | null> {
  const text = await readText(ws, path);
  if (text === null) return null;
  if (name === "*") return { path, line: 1, col: 0 };
  if (name === "default") {
    const i = text.split("\n").findIndex((l) => /^\s*export\s+default\b/.test(l));
    return { path, line: i >= 0 ? i + 1 : 1, col: 0 };
  }
  const decl = findDeclarations(text, name, family, { exportedOnly: true })[0] ?? findDeclarations(text, name, family)[0];
  if (decl) return { path, line: decl.line, col: decl.col, preview: decl.preview };
  if (family === "js" && depth < 4) {
    for (const spec of reexportsOf(text, name)) {
      const next = resolveModule(path, spec, paths, family);
      if (!next || next === path) continue;
      const found = await exportIn(ws, next, name, family, paths, depth + 1);
      if (found && found.line > 1) return found;
    }
  }
  return null;
}

const SEARCH_FILES = 300;
const SEARCH_MS = 5000;
const SEARCH_HITS = 12;

/** Declarations of `name` across the workspace, most likely files first. */
async function searchWorkspace(ws: string, from: string, name: string, family: LangFamily, paths: string[]): Promise<Target[]> {
  const files = searchCandidates(paths, name, family, from).slice(0, SEARCH_FILES);
  const hits: Target[] = [];
  const deadline = Date.now() + SEARCH_MS;
  for (let i = 0; i < files.length && hits.length < SEARCH_HITS && Date.now() < deadline; i += 8) {
    const batch = files.slice(i, i + 8);
    const texts = await Promise.all(batch.map((p) => readText(ws, p)));
    texts.forEach((text, j) => {
      if (!text || !text.includes(name)) return;
      for (const d of findDeclarations(text, name, family)) hits.push({ path: batch[j]!, line: d.line, col: d.col, preview: d.preview });
    });
  }
  return hits.slice(0, SEARCH_HITS);
}

/** Where the symbol (or module path) at `pos` is defined. */
export async function resolveDefinition(ws: string, path: string, text: string, pos: number): Promise<{ name: string; targets: Target[] }> {
  const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
  const lineEnd = text.indexOf("\n", pos);
  const lineText = text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd);
  const lineNo = text.slice(0, lineStart).split("\n").length;
  const family = familyOf(path);

  const mod = moduleStringAt(lineText, pos - lineStart);
  if (mod) {
    const all = await workspacePaths(ws);
    const target = resolveModule(path, mod.spec, new Set(all), family);
    return { name: mod.spec, targets: target ? [{ path: target, line: 1, col: 0 }] : [] };
  }

  const w = wordAt(text, pos);
  if (!w || !family) return { name: w?.word ?? "", targets: [] };
  const name = w.word;
  const afterDot = text[w.from - 1] === ".";

  // An imported name: its module, at the export.
  const imp = afterDot ? null : importOf(text, name, family);
  if (imp) {
    const all = await workspacePaths(ws);
    const set = new Set(all);
    const modPath = resolveModule(path, imp.spec, set, family);
    if (modPath) {
      const t = await exportIn(ws, modPath, imp.imported, family, set);
      return { name, targets: [t ?? { path: modPath, line: 1, col: 0 }] };
    }
  }

  // Declared in this file.
  const local = localDeclaration(text, name, family, lineNo);
  if (local) return { name, targets: [{ path, line: local.line, col: local.col }] };

  // Anywhere in the workspace.
  const all = await workspacePaths(ws);
  return { name, targets: await searchWorkspace(ws, path, name, family, all) };
}

// ---------- the editor side: underline while Cmd is held, jump on Cmd+click ----------
const setLink = StateEffect.define<{ from: number; to: number } | null>();
const linkMark = Decoration.mark({ class: "cm-jv-definition-link" });
const linkField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects) if (e.is(setLink)) return e.value ? Decoration.set([linkMark.range(e.value.from, e.value.to)]) : Decoration.none;
    return tr.docChanged ? deco.map(tr.changes) : deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** The range Cmd+hover underlines at a document position, or null. */
function linkRange(view: EditorView, pos: number): { from: number; to: number } | null {
  const line = view.state.doc.lineAt(pos);
  const mod = moduleStringAt(line.text, pos - line.from);
  if (mod) return { from: line.from + mod.from + 1, to: line.from + mod.to - 1 };
  const w = wordAt(line.text, pos - line.from);
  return w ? { from: line.from + w.from, to: line.from + w.to } : null;
}

export function goToDefinition(ws: string, path: string): Extension {
  const hover = ViewPlugin.fromClass(
    class {
      last: { x: number; y: number } | null = null;
      shown: { from: number; to: number } | null = null;
      constructor(readonly view: EditorView) {
        view.dom.addEventListener("mousemove", this.onMove);
        view.dom.addEventListener("mouseleave", this.clear);
        window.addEventListener("keydown", this.onKey);
        window.addEventListener("keyup", this.onKey);
        window.addEventListener("blur", this.clear);
      }
      onMove = (e: MouseEvent) => {
        this.last = { x: e.clientX, y: e.clientY };
        this.show(modHeld(e));
      };
      onKey = (e: KeyboardEvent) => {
        if (e.key === "Meta" || e.key === "Control") this.show(modHeld(e));
      };
      show(on: boolean) {
        if (!definitionHost.enabled || !on || !this.last) return this.clear();
        const pos = this.view.posAtCoords(this.last);
        const r = pos === null ? null : linkRange(this.view, pos);
        if (r?.from === this.shown?.from && r?.to === this.shown?.to) return;
        this.shown = r;
        this.view.dispatch({ effects: setLink.of(r) });
        this.view.contentDOM.classList.toggle("cm-jv-linking", !!r);
      }
      clear = () => {
        if (!this.shown) return;
        this.shown = null;
        this.view.contentDOM.classList.remove("cm-jv-linking");
        this.view.dispatch({ effects: setLink.of(null) });
      };
      destroy() {
        this.view.dom.removeEventListener("mousemove", this.onMove);
        this.view.dom.removeEventListener("mouseleave", this.clear);
        window.removeEventListener("keydown", this.onKey);
        window.removeEventListener("keyup", this.onKey);
        window.removeEventListener("blur", this.clear);
      }
    },
  );

  const click = EditorView.domEventHandlers({
    mousedown(e, view) {
      if (!definitionHost.enabled || e.button !== 0 || !modHeld(e) || e.altKey || e.shiftKey) return false;
      const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
      if (pos === null) return false;
      e.preventDefault();
      const text = view.state.doc.toString();
      void resolveDefinition(ws, path, text, pos)
        .then(({ name, targets }) => {
          if (!targets.length) definitionHost.notFound(name);
          else if (targets.length === 1) definitionHost.open(ws, targets[0]!);
          else definitionHost.pick(ws, name, targets);
        })
        .catch(() => definitionHost.notFound(""));
      return true;
    },
  });

  const style = EditorView.baseTheme({
    ".cm-jv-definition-link": { textDecoration: "underline", textUnderlineOffset: "2px", cursor: "pointer" },
    ".cm-jv-linking": { cursor: "pointer" },
  });

  return [linkField, hover, Prec.highest(click), style];
}
