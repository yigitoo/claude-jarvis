import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { indentWithTab } from "@codemirror/commands";
import { Compartment, EditorState, Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap, placeholder as cmPlaceholder } from "@codemirror/view";
import type { DbEngine } from "@superskill/protocol";
import { editorBase } from "../../code/theme";
import { editorThemeExtension } from "../../code/themes";
import { useEditorTheme } from "../../code/themes/useEditorTheme";

/** Table name -> its column names, for completion. */
export type SqlSchema = Record<string, readonly string[]>;

async function languageFor(engine: DbEngine, schema: SqlSchema): Promise<Extension> {
  if (engine === "mongodb") return (await import("@codemirror/lang-json")).json();
  const m = await import("@codemirror/lang-sql");
  const dialect = engine === "mysql" ? m.MySQL : engine === "sqlite" ? m.SQLite : m.PostgreSQL;
  return m.sql({ dialect, schema: schema as Record<string, string[]>, upperCaseKeywords: true });
}

const themeSlot = new Compartment();
const langSlot = new Compartment();

/**
 * The query box: the Code screen's CodeMirror setup (same theme and base styles) with SQL in the
 * connection's dialect, or JSON for MongoDB, and the tables of the open database for completion.
 * Mod-Enter runs.
 */
export function QueryEditor({ value, onChange, onRun, engine, schema, label }: { value: string; onChange: (v: string) => void; onRun: () => void; engine: DbEngine; schema: SqlSchema; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const theme = useEditorTheme();
  const cbs = useRef({ onChange, onRun });
  cbs.current = { onChange, onRun };

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          Prec.highest(
            keymap.of([
              { key: "Mod-Enter", preventDefault: true, run: () => (cbs.current.onRun(), true) },
              { key: "Shift-Enter", preventDefault: true, run: () => (cbs.current.onRun(), true) },
              indentWithTab,
            ]),
          ),
          basicSetup,
          editorBase,
          themeSlot.of(editorThemeExtension(theme)),
          langSlot.of([]),
          EditorState.tabSize.of(2),
          EditorView.lineWrapping,
          cmPlaceholder(engine === "mongodb" ? '{"collection": "users", "op": "find", "filter": {}}' : "SELECT * FROM …"),
          EditorView.contentAttributes.of({ "aria-label": label }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) cbs.current.onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
    // The view lives as long as the panel; the rest is reconfigured below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: themeSlot.reconfigure(editorThemeExtension(theme)) });
  }, [theme]);

  useEffect(() => {
    let live = true;
    void languageFor(engine, schema).then((ext) => {
      if (live) view.current?.dispatch({ effects: langSlot.reconfigure(ext) });
    });
    return () => {
      live = false;
    };
  }, [engine, schema]);

  // Text set from outside (a history entry, a starter query): replace the document.
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} className="code-editor h-full min-h-0 overflow-hidden" />;
}
