import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { indentWithTab } from "@codemirror/commands";
import { Compartment, EditorState, Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { getCM, vim, Vim } from "@replit/codemirror-vim";
import { languageFor } from "../languages";
import { clearJump, docOf, jumpStore, setDirty } from "../session";
import { goToDefinition } from "../definitionPlugin";
import { editorBase } from "../theme";
import { editorThemeExtension } from "../themes";
import type { EditorThemeId } from "../themes/ids";
import { useEditorTheme } from "../themes/useEditorTheme";

export interface CursorInfo {
  line: number;
  col: number;
  selected: number;
  vimMode: string | null;
}

/** What `:w`, `:q` and Cmd+S do; set by the screen, read by the editor's commands. */
export const editorCommands: { save: () => void; close: () => void } = { save: () => {}, close: () => {} };

let exDefined = false;
function defineVimEx(): void {
  if (exDefined) return;
  exDefined = true;
  Vim.defineEx("write", "w", () => editorCommands.save());
  Vim.defineEx("quit", "q", () => editorCommands.close());
  Vim.defineEx("wq", "wq", () => {
    editorCommands.save();
    editorCommands.close();
  });
  Vim.defineEx("xit", "x", () => {
    editorCommands.save();
    editorCommands.close();
  });
}

const vimSlot = new Compartment();
const readOnlySlot = new Compartment();
const langSlot = new Compartment();
const wrapSlot = new Compartment();
const themeSlot = new Compartment();

interface Settings {
  vim: boolean;
  readOnly: boolean;
  wrap: boolean;
  theme: EditorThemeId;
}

const vimExt = (on: boolean): Extension => (on ? vim({ status: false }) : []);
const roExt = (on: boolean): Extension => [EditorState.readOnly.of(on), EditorView.editable.of(!on)];
const wrapExt = (on: boolean): Extension => (on ? EditorView.lineWrapping : []);

/**
 * One CodeMirror view for the whole screen; each open file keeps its own EditorState (text, undo
 * history, selection, folds), swapped in when its tab is shown. Settings (Vim, read-only, wrap, theme)
 * are compartments, re-applied whenever a state is shown so a toggle reaches every tab.
 */
export function CodeEditor({
  workspaceId,
  path,
  vim: vimOn,
  readOnly,
  wrap,
  onCursor,
}: {
  workspaceId: string;
  path: string;
  vim: boolean;
  readOnly: boolean;
  wrap: boolean;
  onCursor: (c: CursorInfo) => void;
}) {
  // The colour theme comes from Settings (with Auto following the app's mode), so every editor matches.
  const theme = useEditorTheme();
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const shown = useRef<string | null>(null);
  const settings = useRef<Settings>({ vim: vimOn, readOnly, wrap, theme });
  settings.current = { vim: vimOn, readOnly, wrap, theme };
  const cursorCb = useRef(onCursor);
  cursorCb.current = onCursor;

  // Stash the shown file's state before switching away or unmounting.
  const stash = () => {
    const v = view.current;
    const key = shown.current;
    if (!v || !key) return;
    const [ws, p] = key.split("\u0000") as [string, string];
    const d = docOf(ws, p);
    if (d) d.state = v.state;
  };

  const reportCursor = (v: EditorView) => {
    const sel = v.state.selection.main;
    const line = v.state.doc.lineAt(sel.head);
    let vimMode: string | null = null;
    if (settings.current.vim) {
      const cm = getCM(v);
      const st = cm?.state.vim as { insertMode?: boolean; visualMode?: boolean; visualLine?: boolean; visualBlock?: boolean } | undefined;
      vimMode = st ? (st.insertMode ? "INSERT" : st.visualBlock ? "V-BLOCK" : st.visualLine ? "V-LINE" : st.visualMode ? "VISUAL" : "NORMAL") : "NORMAL";
    }
    cursorCb.current({ line: line.number, col: sel.head - line.from + 1, selected: Math.abs(sel.to - sel.from), vimMode });
  };

  const buildState = (ws: string, p: string, text: string): EditorState => {
    const s = settings.current;
    return EditorState.create({
      doc: text,
      extensions: [
        // Vim first, so its keys win over the default keymap.
        vimSlot.of(vimExt(s.vim)),
        Prec.highest(
          keymap.of([
            { key: "Mod-s", preventDefault: true, run: () => (editorCommands.save(), true) },
            indentWithTab,
          ]),
        ),
        basicSetup,
        editorBase,
        themeSlot.of(editorThemeExtension(s.theme)),
        goToDefinition(ws, p),
        langSlot.of([]),
        readOnlySlot.of(roExt(s.readOnly)),
        wrapSlot.of(wrapExt(s.wrap)),
        EditorState.tabSize.of(2),
        EditorView.updateListener.of((u) => {
          const d = docOf(ws, p);
          // Keep the stored state current, so saving reads what is on screen. (null = reloading.)
          if (d?.state) d.state = u.state;
          if (u.docChanged && d) {
            const doc = u.state.doc;
            setDirty(ws, p, doc.length !== d.saved.length || doc.toString() !== d.saved);
          }
          if (u.docChanged || u.selectionSet || u.focusChanged) reportCursor(u.view);
        }),
        EditorView.contentAttributes.of({ "aria-label": `Editor: ${p}` }),
      ],
    });
  };

  // Create the view once.
  useEffect(() => {
    defineVimEx();
    const v = new EditorView({ parent: host.current! });
    view.current = v;
    // Vim mode changes don't always come with a selection change: poll the mode on keys.
    const onKey = () => requestAnimationFrame(() => view.current && reportCursor(view.current));
    v.dom.addEventListener("keyup", onKey);
    return () => {
      stash();
      v.dom.removeEventListener("keyup", onKey);
      v.destroy();
      view.current = null;
      shown.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Show the active file.
  useEffect(() => {
    const v = view.current;
    const d = docOf(workspaceId, path);
    if (!v || !d) return;
    const key = `${workspaceId}\u0000${path}`;
    // A new file, or the same file read again from disk (its state was dropped).
    if (shown.current !== key || d.state === null) {
      if (shown.current !== key) stash();
      let state = d.state;
      if (!state) {
        state = buildState(workspaceId, path, d.saved);
        d.state = state;
        const lang = languageFor(path);
        if (lang) {
          void lang.load().then((ext) => {
            const now = docOf(workspaceId, path);
            if (!now?.state) return;
            if (shown.current === key && view.current) view.current.dispatch({ effects: langSlot.reconfigure(ext) });
            else now.state = now.state.update({ effects: langSlot.reconfigure(ext) }).state;
          });
        }
      }
      v.setState(state);
      shown.current = key;
    }
    const s = settings.current;
    v.dispatch({ effects: [vimSlot.reconfigure(vimExt(s.vim)), readOnlySlot.reconfigure(roExt(s.readOnly)), wrapSlot.reconfigure(wrapExt(s.wrap)), themeSlot.reconfigure(editorThemeExtension(s.theme))] });
    reportCursor(v);
    // A state swapped in after a reload has a new identity: depend on it too.
  }, [workspaceId, path, vimOn, readOnly, wrap, theme, docOf(workspaceId, path)]); // eslint-disable-line react-hooks/exhaustive-deps

  // A jump (go to definition) to this file: put the cursor on the line once it is shown.
  const jump = jumpStore.use();
  useEffect(() => {
    const v = view.current;
    if (!v || !jump || jump.ws !== workspaceId || jump.path !== path || shown.current !== `${workspaceId}\u0000${path}`) return;
    const doc = v.state.doc;
    const line = doc.line(Math.min(Math.max(1, jump.line), doc.lines));
    const at = Math.min(line.from + Math.max(0, jump.col), line.to);
    v.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: "center" }) });
    v.focus();
    clearJump();
  }, [jump, workspaceId, path, docOf(workspaceId, path)]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={host} className="h-full min-h-0 w-full" />;
}

/** Focus the editor (after quick open, after closing a dialog). */
export function focusEditor(): void {
  (document.querySelector(".code-screen .cm-content") as HTMLElement | null)?.focus();
}
