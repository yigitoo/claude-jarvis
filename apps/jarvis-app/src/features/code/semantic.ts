import { highlightingFor, syntaxTree } from "@codemirror/language";
import { Prec, RangeSetBuilder, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { tags as t, type Tag } from "@lezer/highlight";

/**
 * Name-based highlighting the grammars can't do on their own: `self`/`cls` and builtins in
 * Python, builtins and package qualifiers in Go. Marks take the active theme's class for a tag
 * (highlightingFor), so every theme colours them. Highest precedence puts these marks inside the
 * grammar's spans, so their colour wins.
 */
type Classify = (name: string, node: { parent: string | null; next: string | null }, state: EditorState, ctx: Ctx) => Tag | null;
interface Ctx {
  imports: Set<string>;
}

export const PY_BUILTINS = new Set(
  "print len range str int float list dict set tuple bool bytes bytearray object type open isinstance issubclass super enumerate zip map filter sorted reversed min max sum abs any all repr hash id input iter next getattr setattr hasattr delattr callable vars dir round format chr ord divmod pow staticmethod classmethod property frozenset complex slice memoryview globals locals Exception BaseException ValueError TypeError KeyError IndexError RuntimeError NotImplementedError StopIteration AttributeError OSError ImportError".split(" "),
);
export const GO_BUILTINS = new Set("append cap clear close complex copy delete imag len make max min new panic print println real recover".split(" "));

const python: Classify = (name, node) => {
  if (name === "self" || name === "cls") return t.self;
  if (PY_BUILTINS.has(name) && node.parent !== "FunctionDefinition" && node.parent !== "ClassDefinition") return t.standard(t.variableName);
  return null;
};

const go: Classify = (name, node, _state, ctx) => {
  if (node.parent === "CallExpr" && GO_BUILTINS.has(name)) return t.standard(t.variableName);
  if (node.parent === "SelectorExpr" && node.next === "." && ctx.imports.has(name)) return t.namespace;
  return null;
};

/** Go import names: the last path segment, or the alias. */
export function goImports(text: string): Set<string> {
  const names = new Set<string>();
  const block = /import\s*(\(([\s\S]*?)\)|([^\n]+))/g;
  for (const m of text.matchAll(block)) {
    const body = m[2] ?? m[3] ?? "";
    for (const line of body.split("\n")) {
      const im = /^\s*([A-Za-z_]\w*\s+)?"([^"]+)"/.exec(line);
      if (!im) continue;
      const alias = im[1]?.trim();
      names.add(alias && alias !== "_" && alias !== "." ? alias : im[2]!.split("/").pop()!.replace(/^go-|-go$/, "").replace(/[^\w]/g, ""));
    }
  }
  return names;
}

function build(view: EditorView, classify: Classify, nodeName: string, ctxOf: (s: EditorState) => Ctx): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const { state } = view;
  const ctx = ctxOf(state);
  const tree = syntaxTree(state);
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (n) => {
        if (n.name !== nodeName) return;
        const node = n.node;
        const tag = classify(state.sliceDoc(n.from, n.to), { parent: node.parent?.name ?? null, next: node.nextSibling?.name ?? null }, state, ctx);
        if (!tag) return;
        const cls = highlightingFor(state, [tag]);
        if (cls) builder.add(n.from, n.to, Decoration.mark({ class: cls }));
      },
    });
  }
  return builder.finish();
}

function plugin(classify: Classify, nodeName: string, ctxOf: (s: EditorState) => Ctx = () => ({ imports: new Set() })): Extension {
  return Prec.highest(
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet;
        constructor(view: EditorView) {
          this.decorations = build(view, classify, nodeName, ctxOf);
        }
        update(u: ViewUpdate) {
          if (u.docChanged || u.viewportChanged || syntaxTree(u.state) !== syntaxTree(u.startState) || u.transactions.some((tr) => tr.reconfigured)) {
            this.decorations = build(u.view, classify, nodeName, ctxOf);
          }
        }
      },
      { decorations: (v) => v.decorations },
    ),
  );
}

export const pythonSemantic = (): Extension => plugin(python, "VariableName");
export const goSemantic = (): Extension => plugin(go, "VariableName", (s) => ({ imports: goImports(s.doc.sliceString(0, Math.min(s.doc.length, 20000))) }));
