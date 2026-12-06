import { Tag, tags as t } from "@lezer/highlight";

/**
 * Highlight tags the stock grammars don't have, so themes can colour a language's own tokens the
 * way VS Code does. Each is a child (or a refinement) of a stock tag: a theme that doesn't style it falls back to
 * the parent. languages.ts attaches them to the grammars; semantic.ts to names (self, builtins).
 */
/** Modified tags can't be parents, so these refine the stock tag with a modifier of their own. */
const refine = (name: string, base: Tag): Tag => Tag.defineModifier(name)(base);

export const jv = {
  /** Rust 'a */
  lifetime: refine("lifetime", t.special(t.variableName)),
  /** Rust #[derive(..)] */
  attribute: Tag.define(t.meta),
  /** Python @decorator */
  decorator: Tag.define(t.meta),
  /** Ruby @x @@x $x */
  instanceVar: refine("instanceVar", t.special(t.variableName)),
  /** Ruby :symbol */
  symbol: Tag.define(t.atom),
  /** Ruby Constant (and class names) */
  constantName: Tag.define(t.className),
  /** Ruby method name after def */
  methodDef: refine("method", t.function(t.definition(t.variableName))),
  /** CSS selectors: .class, #id, tag, :pseudo */
  cssClass: Tag.define(t.className),
  cssId: Tag.define(t.labelName),
  cssTag: Tag.define(t.tagName),
  cssPseudo: refine("pseudo", t.constant(t.className)),
  /** CSS keyword values: block, auto, solid */
  cssValue: Tag.define(t.atom),
};
