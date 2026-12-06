import { describe, expect, it } from "vitest";
import { ensureSyntaxTree, type LanguageSupport } from "@codemirror/language";
import { EditorState, type Extension } from "@codemirror/state";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { languageFor } from "./languages";
import { goImports } from "./semantic";
import { jv } from "./themes/tags";

const probe = tagHighlighter([
  { tag: jv.lifetime, class: "lifetime" },
  { tag: jv.attribute, class: "attribute" },
  { tag: t.macroName, class: "macro" },
  { tag: jv.decorator, class: "decorator" },
  { tag: jv.instanceVar, class: "ivar" },
  { tag: jv.symbol, class: "symbol" },
  { tag: jv.constantName, class: "constant" },
  { tag: jv.methodDef, class: "method" },
  { tag: t.self, class: "self" },
  { tag: t.standard(t.variableName), class: "builtin" },
  { tag: jv.cssClass, class: "selector" },
  { tag: jv.cssId, class: "selector" },
  { tag: jv.cssValue, class: "value" },
  { tag: t.unit, class: "unit" },
  { tag: t.color, class: "color" },
  { tag: t.attributeValue, class: "attrValue" },
  { tag: t.attributeName, class: "attrName" },
  { tag: t.tagName, class: "tag" },
  { tag: t.special(t.brace), class: "interp" },
  { tag: t.typeName, class: "type" },
  { tag: t.function(t.propertyName), class: "fn" },
]);

/** Text -> class for every highlighted token in a sample. */
async function classes(file: string, doc: string): Promise<{ get: (text: string) => string | undefined }> {
  const loaded = (await languageFor(file)!.load()) as Extension;
  const state = EditorState.create({ doc, extensions: [loaded as LanguageSupport | Extension] });
  const tree = ensureSyntaxTree(state, doc.length, 5000)!;
  const out = new Map<string, string>();
  highlightTree(tree, probe, (from, to, cls) => out.set(doc.slice(from, to), cls));
  // A span can hold more than the token (an inherited style covers `@name` whole): exact first, then containing.
  return { get: (text) => out.get(text) ?? [...out].find(([k]) => k.includes(text))?.[1] };
}

describe("per-language tokens", () => {
  it("Rust: lifetimes, macros, attributes, types", async () => {
    const c = await classes("a.rs", "#[derive(Debug)]\nstruct A<'a> { s: &'a str }\nfn main() { println!(\"x\"); }\n");
    expect(c.get("'a")).toBe("lifetime");
    expect(c.get("println")).toBe("macro");
    expect(c.get("derive")).toBe("attribute");
    expect(c.get("A")).toBe("type");
  });

  it("Python: decorators", async () => {
    const c = await classes("a.py", "@dataclass\nclass A:\n    pass\n");
    expect(c.get("dataclass")).toBe("decorator");
  });

  it("Ruby: ivars, symbols, constants, method names, builtins, self", async () => {
    const c = await classes("a.rb", "class Foo\n  def bar\n    @x = :sym\n    puts self\n  end\nend\n");
    expect(c.get("@x")).toBe("ivar");
    expect(c.get(":sym")).toBe("symbol");
    expect(c.get("Foo")).toBe("constant");
    expect(c.get("bar")).toBe("method");
    expect(c.get("puts")).toBe("builtin");
    expect(c.get("self")).toBe("self");
  });

  it("CSS: selectors, values, units, colours", async () => {
    const c = await classes("a.css", ".card #main { display: block; width: 10px; color: #fff; }");
    expect(c.get("card")).toBe("selector");
    expect(c.get("#main")).toBe("selector");
    expect(c.get("block")).toBe("value");
    expect(c.get("px")).toBe("unit");
    expect(c.get("#fff")).toBe("color");
  });

  it("HTML: tags, attribute names and values", async () => {
    const c = await classes("a.html", '<a href="/x">hi</a>');
    expect(c.get("a")).toBe("tag");
    expect(c.get("href")).toBe("attrName");
    expect(c.get('"/x"')).toBe("attrValue");
  });

  it("TS: this, template interpolation, types", async () => {
    const c = await classes("a.ts", "const s: Foo = `${this.x}`;");
    expect(c.get("this")).toBe("self");
    expect(c.get("${")).toBe("interp");
    expect(c.get("Foo")).toBe("type");
  });

  it("Go: import names for package qualifiers", () => {
    expect([...goImports('import (\n\t"fmt"\n\tstr "strings"\n\t"net/http"\n)\n')]).toEqual(["fmt", "str", "http"]);
    expect([...goImports('import "os"\n')]).toEqual(["os"]);
  });
});

describe("Go grammar extras", () => {
  it("colours make/new as builtins and method calls as functions", async () => {
    const c = await classes("a.go", 'package main\nfunc main() { s := make([]int, 0); fmt.Println(s) }\n');
    expect(c.get("make")).toBe("builtin");
    expect(c.get("Println")).toBe("fn");
  });
});
