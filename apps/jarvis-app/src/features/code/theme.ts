import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { jv } from "./themes/tags";

/**
 * The editor in the brand: graphite ground, ivory text, one accent. Every colour is a CSS
 * variable from the app's tokens, so light and dark follow the app's theme on their own.
 * Syntax reads by tone, not by hue: keywords take the signal, definitions are ivory and heavier,
 * strings are muted, comments recede; literals take a quieter mix of the signal.
 */
const literal = "color-mix(in oklab, var(--signal) 62%, var(--fg))";

export const jarvisHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword, t.modifier], color: "var(--signal-text)" },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: "var(--fg-subtle)", fontStyle: "italic" },
  { tag: [t.string, t.special(t.string), t.regexp, t.character], color: "var(--code-string)" },
  { tag: [t.number, t.bool, t.null, t.atom, t.unit, t.escape], color: literal },
  { tag: [t.definition(t.variableName), t.function(t.definition(t.variableName)), t.definition(t.propertyName), t.className, t.typeName, t.namespace], color: "var(--fg)", fontWeight: "600" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--fg)" },
  { tag: [t.propertyName, t.attributeName], color: "var(--code-prop)" },
  { tag: [t.tagName, t.angleBracket], color: "var(--signal-text)" },
  { tag: [t.operator, t.punctuation, t.separator, t.bracket, t.derefOperator], color: "var(--fg-muted)" },
  { tag: [t.meta, t.annotation, t.processingInstruction], color: "var(--fg-muted)" },
  { tag: t.heading, color: "var(--fg)", fontWeight: "700" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.link, color: "var(--signal-text)", textDecoration: "underline" },
  { tag: t.url, color: "var(--fg-muted)" },
  { tag: t.invalid, color: "var(--danger-text)" },
  { tag: [t.inserted], color: "var(--fg)" },
  { tag: [t.deleted], color: "var(--danger-text)" },
  // Language-specific tokens (see themes/tags.ts), in the same tones.
  { tag: t.self, color: literal, fontStyle: "italic" },
  { tag: [t.standard(t.variableName), t.standard(t.function(t.variableName)), t.macroName, jv.decorator], color: "var(--signal-text)" },
  { tag: [jv.lifetime, jv.symbol, jv.cssValue, t.unit, t.color], color: literal },
  { tag: [jv.attribute], color: "var(--fg-muted)" },
  { tag: [jv.cssClass, jv.cssId, jv.cssTag, jv.cssPseudo, jv.constantName], color: "var(--fg)", fontWeight: "600" },
  { tag: [t.attributeValue], color: "var(--code-string)" },
  { tag: [t.special(t.brace)], color: "var(--signal-text)" },
  { tag: [jv.instanceVar], color: "var(--code-prop)" },
  { tag: [jv.methodDef], color: "var(--fg)", fontWeight: "600" },
]);

export const jarvisTheme = EditorView.theme({
  "&": { height: "100%", backgroundColor: "var(--code-bg)", color: "var(--fg)", fontSize: "var(--code-fs)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.6", overscrollBehavior: "contain" },
  ".cm-content": { caretColor: "var(--signal)", paddingBlock: "8px" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--signal)", borderLeftWidth: "2px" },
  // Vim's block cursor in normal mode.
  ".cm-fat-cursor": { background: "color-mix(in oklab, var(--signal) 70%, transparent) !important", color: "var(--signal-fg) !important" },
  "&:not(.cm-focused) .cm-fat-cursor": { background: "none !important", outline: "1px solid var(--signal)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "color-mix(in oklab, var(--signal) 24%, transparent) !important" },
  ".cm-activeLine": { backgroundColor: "color-mix(in oklab, var(--fg) 4%, transparent)" },
  ".cm-selectionMatch": { backgroundColor: "color-mix(in oklab, var(--fg) 10%, transparent)" },
  ".cm-searchMatch": { backgroundColor: "color-mix(in oklab, var(--signal) 18%, transparent)", outline: "1px solid color-mix(in oklab, var(--signal) 45%, transparent)" },
  ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: "color-mix(in oklab, var(--signal) 40%, transparent)" },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: "color-mix(in oklab, var(--fg) 12%, transparent)", outline: "1px solid var(--border-strong)" },
  "&.cm-focused .cm-nonmatchingBracket": { color: "var(--danger-text)" },
  ".cm-gutters": { backgroundColor: "var(--code-bg)", color: "var(--fg-subtle)", border: "none", fontFamily: "var(--font-mono)" },
  ".cm-lineNumbers .cm-gutterElement": { paddingInline: "12px 10px", minWidth: "3ch", fontVariantNumeric: "tabular-nums" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--fg)" },
  ".cm-foldGutter .cm-gutterElement": { color: "var(--fg-subtle)", paddingInline: "2px 6px" },
  ".cm-foldPlaceholder": { backgroundColor: "var(--surface-2)", border: "none", color: "var(--fg-muted)", paddingInline: "6px", borderRadius: "4px" },
  ".cm-tooltip": { backgroundColor: "var(--surface)", color: "var(--fg)", border: "none", borderRadius: "8px", boxShadow: "var(--elevation-float)", overflow: "hidden" },
  ".cm-tooltip-autocomplete > ul > li": { paddingBlock: "3px !important", fontFamily: "var(--font-mono)" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--signal-soft)", color: "var(--fg)" },
  ".cm-completionMatchedText": { textDecoration: "none", color: "var(--signal-text)" },
  // The search panel (Cmd+F): a quiet bar under the editor.
  ".cm-panels": { backgroundColor: "var(--surface)", color: "var(--fg)", borderColor: "var(--border) !important" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--border)" },
  ".cm-panel.cm-search": { padding: "8px 10px", fontFamily: "var(--font-sans)", fontSize: "13px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" },
  ".cm-panel.cm-search br": { flexBasis: "100%", height: 0 },
  ".cm-panel.cm-search input[type=checkbox]": { accentColor: "var(--signal)", margin: "0 4px 0 0" },
  ".cm-panel.cm-search label": { display: "inline-flex", alignItems: "center", color: "var(--fg-muted)", fontSize: "12px", marginInline: "2px 6px" },
  ".cm-textfield": { backgroundColor: "var(--surface-2)", color: "var(--fg)", border: "1px solid var(--border)", borderRadius: "6px", padding: "4px 8px", fontFamily: "var(--font-mono)", fontSize: "13px", margin: 0 },
  ".cm-textfield:focus": { outline: "2px solid var(--signal)", outlineOffset: "-1px" },
  ".cm-button": { backgroundImage: "none", backgroundColor: "var(--surface-2)", color: "var(--fg)", border: "none", borderRadius: "6px", padding: "4px 10px", fontSize: "12px", margin: 0, textTransform: "none" },
  ".cm-button:hover": { backgroundColor: "var(--surface-3)" },
  ".cm-panel.cm-search [name=close]": { color: "var(--fg-muted)", fontSize: "18px", right: "8px", top: "6px" },
  // Vim's command line (":w") and status.
  ".cm-vim-panel": { padding: "4px 12px", fontFamily: "var(--font-mono)", fontSize: "13px", backgroundColor: "var(--surface)" },
  ".cm-vim-panel input": { color: "var(--fg)", fontFamily: "var(--font-mono)", caretColor: "var(--signal)" },
});

export const jarvisEditorTheme = [jarvisTheme, syntaxHighlighting(jarvisHighlight)];

/**
 * Layout every editor theme shares: the app's mono font and size, spacing, panel and field
 * shapes. Colours live in the theme itself (Jarvis above, or a palette in themes/), so swapping
 * the theme never moves a line.
 */
export const editorBase = EditorView.theme({
  "&": { height: "100%", fontSize: "var(--code-fs)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.6", overscrollBehavior: "contain" },
  ".cm-content": { paddingBlock: "8px" },
  ".cm-cursor, .cm-dropCursor": { borderLeftWidth: "2px" },
  ".cm-gutters": { border: "none", fontFamily: "var(--font-mono)" },
  ".cm-lineNumbers .cm-gutterElement": { paddingInline: "12px 10px", minWidth: "3ch", fontVariantNumeric: "tabular-nums" },
  ".cm-foldGutter .cm-gutterElement": { paddingInline: "2px 6px" },
  ".cm-foldPlaceholder": { border: "none", paddingInline: "6px", borderRadius: "4px" },
  ".cm-tooltip": { border: "none", borderRadius: "8px", boxShadow: "var(--elevation-float)", overflow: "hidden" },
  ".cm-tooltip-autocomplete > ul > li": { paddingBlock: "3px !important", fontFamily: "var(--font-mono)" },
  ".cm-completionMatchedText": { textDecoration: "none" },
  ".cm-panel.cm-search": { padding: "8px 10px", fontFamily: "var(--font-sans)", fontSize: "13px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" },
  ".cm-panel.cm-search br": { flexBasis: "100%", height: 0 },
  ".cm-panel.cm-search input[type=checkbox]": { margin: "0 4px 0 0" },
  ".cm-panel.cm-search label": { display: "inline-flex", alignItems: "center", fontSize: "12px", marginInline: "2px 6px" },
  ".cm-textfield": { borderRadius: "6px", padding: "4px 8px", fontFamily: "var(--font-mono)", fontSize: "13px", margin: 0 },
  ".cm-button": { backgroundImage: "none", border: "none", borderRadius: "6px", padding: "4px 10px", fontSize: "12px", margin: 0, textTransform: "none" },
  ".cm-panel.cm-search [name=close]": { fontSize: "18px", right: "8px", top: "6px" },
  ".cm-vim-panel": { padding: "4px 12px", fontFamily: "var(--font-mono)", fontSize: "13px" },
  ".cm-vim-panel input": { fontFamily: "var(--font-mono)" },
});
