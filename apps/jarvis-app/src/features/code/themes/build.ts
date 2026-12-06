import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { jv } from "./tags";

/** The editor's frame: ground, gutter, selection, cursor, search, panels. */
export interface ChromeColors {
  bg: string;
  fg: string;
  /** Secondary text in panels (labels, the close button). */
  muted: string;
  /** Defaults to bg. */
  gutterBg?: string;
  gutterFg: string;
  activeGutterFg: string;
  activeLine: string;
  selection: string;
  selectionMatch: string;
  searchMatch: string;
  searchMatchSelected: string;
  cursor: string;
  matchingBracket: string;
  /** Fold arrows; defaults to gutterFg. */
  fold?: string;
  foldPlaceholderBg: string;
  /** Search panel, Vim command line and tooltips. */
  panelBg: string;
  border: string;
  /** Focus rings, matched completion text, checkboxes. */
  accent: string;
}

/** Syntax colours by role; optional ones fall back to a close relative. */
export interface SyntaxColors {
  keyword: string;
  /** if/return/for; defaults to keyword. */
  control?: string;
  /** const/let/class/function, modifiers like private; defaults to keyword. */
  storage?: string;
  /** import/export/from; defaults to control, then keyword. */
  module?: string;
  string: string;
  regexp?: string;
  escape?: string;
  number: string;
  /** true/false/null/this; defaults to number. */
  constant?: string;
  comment: string;
  commentItalic?: boolean;
  variable: string;
  /** A name being declared; defaults to variable. */
  definition?: string;
  function: string;
  /** A function being declared; defaults to function. */
  functionDef?: string;
  type: string;
  /** Defaults to type. */
  className?: string;
  /** Defaults to type. */
  namespace?: string;
  property: string;
  operator: string;
  punctuation: string;
  tag: string;
  attribute: string;
  meta?: string;
  heading?: string;
  link?: string;
  invalid: string;
  inserted?: string;
  deleted?: string;
  // Per-language roles; each falls back to a close stock role when a palette leaves it out.
  /** this / self / cls; defaults to constant. */
  self?: string;
  /** print, len, puts, make, append; defaults to function. */
  builtin?: string;
  /** Python @decorator; defaults to function. */
  decorator?: string;
  /** Rust println!; defaults to function. */
  macro?: string;
  /** Rust 'a; defaults to storage. */
  lifetime?: string;
  /** Rust #[...]; defaults to meta. */
  annotation?: string;
  /** CSS selectors; defaults to type. */
  selector?: string;
  /** CSS keyword values; defaults to constant. */
  value?: string;
  /** CSS units; defaults to number. */
  unit?: string;
  /** CSS colours (#fff); defaults to number. */
  color?: string;
  /** < > around HTML/JSX tags; defaults to punctuation. */
  tagBracket?: string;
  /** HTML/JSX attribute values; defaults to string. */
  attributeValue?: string;
  /** ${ } in template strings, #{ } in Ruby; defaults to keyword. */
  interpolation?: string;
  /** Ruby @x; defaults to property. */
  instanceVar?: string;
  /** Ruby :sym; defaults to constant. */
  symbol?: string;
  /** Ruby Constant; defaults to type. */
  constantName?: string;
  /** Bold function names (Gruvbox does). */
  boldFunctions?: boolean;
  italicTypes?: boolean;
  italicKeywords?: boolean;
}

export interface Palette {
  dark: boolean;
  chrome: ChromeColors;
  syntax: SyntaxColors;
}

export function buildHighlight(s: SyntaxColors): HighlightStyle {
  const control = s.control ?? s.keyword;
  const kwStyle = s.italicKeywords ? { fontStyle: "italic" } : {};
  const fnStyle = s.boldFunctions ? { fontWeight: "600" } : {};
  const typeStyle = s.italicTypes ? { fontStyle: "italic" } : {};
  return HighlightStyle.define([
    { tag: [t.keyword, t.operatorKeyword], color: s.keyword, ...kwStyle },
    { tag: [t.controlKeyword], color: control, ...kwStyle },
    { tag: [t.definitionKeyword, t.modifier], color: s.storage ?? s.keyword, ...kwStyle },
    { tag: [t.moduleKeyword], color: s.module ?? control, ...kwStyle },
    { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: s.comment, ...(s.commentItalic === false ? {} : { fontStyle: "italic" }) },
    { tag: [t.string, t.special(t.string), t.character, t.docString], color: s.string },
    { tag: [t.regexp], color: s.regexp ?? s.string },
    { tag: [t.escape], color: s.escape ?? s.constant ?? s.number },
    { tag: [t.number, t.integer, t.float], color: s.number },
    { tag: [t.bool, t.null, t.atom, t.constant(t.variableName)], color: s.constant ?? s.number },
    { tag: [t.variableName, t.labelName], color: s.variable },
    { tag: [t.definition(t.variableName)], color: s.definition ?? s.variable },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: s.function, ...fnStyle },
    { tag: [t.function(t.definition(t.variableName))], color: s.functionDef ?? s.function, ...fnStyle },
    { tag: [t.typeName], color: s.type, ...typeStyle },
    { tag: [t.className, t.definition(t.typeName)], color: s.className ?? s.type, ...typeStyle },
    { tag: [t.namespace], color: s.namespace ?? s.type },
    { tag: [t.propertyName, t.definition(t.propertyName)], color: s.property },
    { tag: [t.attributeName], color: s.attribute },
    { tag: [t.tagName], color: s.tag },
    { tag: [t.operator, t.derefOperator, t.typeOperator, t.updateOperator, t.compareOperator, t.logicOperator, t.arithmeticOperator, t.bitwiseOperator], color: s.operator },
    { tag: [t.punctuation, t.separator, t.bracket, t.squareBracket, t.paren, t.brace], color: s.punctuation },
    { tag: [t.meta, t.annotation, t.processingInstruction], color: s.meta ?? s.comment },
    { tag: t.heading, color: s.heading ?? s.keyword, fontWeight: "700" },
    { tag: t.strong, fontWeight: "700" },
    { tag: t.emphasis, fontStyle: "italic" },
    { tag: t.strikethrough, textDecoration: "line-through" },
    { tag: t.link, color: s.link ?? s.string, textDecoration: "underline" },
    { tag: t.url, color: s.link ?? s.string },
    { tag: t.invalid, color: s.invalid },
    { tag: t.inserted, color: s.inserted ?? s.string },
    { tag: t.deleted, color: s.deleted ?? s.invalid },
    { tag: t.changed, color: s.constant ?? s.number },
    // Language-specific tokens (see tags.ts).
    { tag: t.self, color: s.self ?? s.constant ?? s.number, ...kwStyle },
    { tag: [t.standard(t.variableName), t.standard(t.function(t.variableName))], color: s.builtin ?? s.function },
    { tag: [jv.decorator], color: s.decorator ?? s.function },
    { tag: [t.macroName], color: s.macro ?? s.function },
    { tag: [jv.lifetime], color: s.lifetime ?? s.storage ?? s.keyword, fontStyle: "italic" },
    { tag: [jv.attribute], color: s.annotation ?? s.meta ?? s.comment },
    { tag: [jv.cssClass, jv.cssId, jv.cssTag, jv.cssPseudo], color: s.selector ?? s.type },
    { tag: [jv.cssValue], color: s.value ?? s.constant ?? s.number },
    { tag: [t.unit], color: s.unit ?? s.number },
    { tag: [t.color], color: s.color ?? s.number },
    { tag: [t.attributeValue], color: s.attributeValue ?? s.string },
    { tag: [t.angleBracket], color: s.tagBracket ?? s.punctuation },
    { tag: [t.special(t.brace)], color: s.interpolation ?? s.keyword },
    { tag: [jv.instanceVar], color: s.instanceVar ?? s.property },
    { tag: [jv.symbol], color: s.symbol ?? s.constant ?? s.number },
    { tag: [jv.constantName], color: s.constantName ?? s.type },
    { tag: [jv.methodDef], color: s.functionDef ?? s.function, ...fnStyle },
  ]);
}

export function buildChrome(c: ChromeColors, dark: boolean): Extension {
  return EditorView.theme(
    {
      "&": { backgroundColor: c.bg, color: c.fg },
      ".cm-content": { caretColor: c.cursor },
      ".cm-cursor, .cm-dropCursor": { borderLeftColor: c.cursor },
      // Vim's block cursor in normal mode.
      ".cm-fat-cursor": { background: `color-mix(in srgb, ${c.cursor} 75%, transparent) !important`, color: `${c.bg} !important` },
      "&:not(.cm-focused) .cm-fat-cursor": { background: "none !important", outline: `1px solid ${c.cursor}` },
      "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: `${c.selection} !important` },
      ".cm-activeLine": { backgroundColor: c.activeLine },
      ".cm-selectionMatch": { backgroundColor: c.selectionMatch },
      ".cm-searchMatch": { backgroundColor: c.searchMatch, outline: `1px solid ${c.searchMatchSelected}` },
      ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: c.searchMatchSelected },
      "&.cm-focused .cm-matchingBracket": { backgroundColor: c.matchingBracket, outline: `1px solid color-mix(in srgb, ${c.fg} 35%, transparent)` },
      "&.cm-focused .cm-nonmatchingBracket": { color: "#f44747" },
      ".cm-gutters": { backgroundColor: c.gutterBg ?? c.bg, color: c.gutterFg },
      ".cm-activeLineGutter": { backgroundColor: "transparent", color: c.activeGutterFg },
      ".cm-foldGutter .cm-gutterElement": { color: c.fold ?? c.gutterFg },
      ".cm-foldGutter .cm-gutterElement:hover": { color: c.fg },
      ".cm-foldPlaceholder": { backgroundColor: c.foldPlaceholderBg, color: c.muted },
      ".cm-tooltip": { backgroundColor: c.panelBg, color: c.fg, outline: `1px solid ${c.border}` },
      ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: c.selection, color: c.fg },
      ".cm-completionMatchedText": { color: c.accent },
      ".cm-panels": { backgroundColor: c.panelBg, color: c.fg, borderColor: `${c.border} !important` },
      ".cm-panels.cm-panels-bottom": { borderTop: `1px solid ${c.border}` },
      ".cm-panel.cm-search input[type=checkbox]": { accentColor: c.accent },
      ".cm-panel.cm-search label": { color: c.muted },
      ".cm-textfield": { backgroundColor: c.bg, color: c.fg, border: `1px solid ${c.border}` },
      ".cm-textfield:focus": { outline: `2px solid ${c.accent}`, outlineOffset: "-1px" },
      ".cm-button": { backgroundColor: `color-mix(in srgb, ${c.fg} 10%, ${c.panelBg})`, color: c.fg },
      ".cm-button:hover": { backgroundColor: `color-mix(in srgb, ${c.fg} 18%, ${c.panelBg})` },
      ".cm-panel.cm-search [name=close]": { color: c.muted },
      ".cm-vim-panel": { backgroundColor: c.panelBg },
      ".cm-vim-panel input": { color: c.fg, caretColor: c.cursor },
    },
    { dark },
  );
}

export function buildTheme(p: Palette): Extension {
  return [buildChrome(p.chrome, p.dark), syntaxHighlighting(buildHighlight(p.syntax))];
}
