import { describe, expect, it } from "vitest";
import { findDeclarations, importOf, localDeclaration, moduleStringAt, reexportsOf, resolveModule, searchCandidates, wordAt } from "./definition";

const paths = new Set([
  "apps/jarvis-app/test/mock/bus.ts",
  "apps/jarvis-app/test/mock/clock.ts",
  "apps/jarvis-app/test/mock/util/index.ts",
  "packages/protocol/package.json",
  "packages/protocol/src/index.ts",
  "py/app/models.py",
  "py/app/pkg/__init__.py",
  "py/app/main.py",
]);

describe("go to definition", () => {
  it("finds the word and the module string under the cursor", () => {
    expect(wordAt("const iso = 1", 8)).toEqual({ word: "iso", from: 6, to: 9 });
    expect(moduleStringAt('import { iso } from "./clock.ts";', 24)?.spec).toBe("./clock.ts");
    expect(moduleStringAt('import { iso } from "./clock.ts";', 10)).toBeNull();
    expect(moduleStringAt("from .models import User", 7)?.spec).toBe(".models");
  });

  it("resolves relative modules, .js written for .ts, index files and workspace packages", () => {
    const from = "apps/jarvis-app/test/mock/bus.ts";
    expect(resolveModule(from, "./clock.ts", paths)).toBe("apps/jarvis-app/test/mock/clock.ts");
    expect(resolveModule(from, "./clock", paths)).toBe("apps/jarvis-app/test/mock/clock.ts");
    expect(resolveModule(from, "./clock.js", paths)).toBe("apps/jarvis-app/test/mock/clock.ts");
    expect(resolveModule(from, "./util", paths)).toBe("apps/jarvis-app/test/mock/util/index.ts");
    expect(resolveModule(from, "@superskill/protocol", paths)).toBe("packages/protocol/src/index.ts");
    expect(resolveModule(from, "react", paths)).toBeNull();
    expect(resolveModule("py/app/main.py", ".models", paths)).toBe("py/app/models.py");
    expect(resolveModule("py/app/main.py", ".pkg", paths)).toBe("py/app/pkg/__init__.py");
  });

  it("knows where an imported name comes from", () => {
    const src = 'import { JarvisEventSchema, type JarvisEvent } from "@superskill/protocol";\nimport { iso as now } from "./clock.ts";\nimport Foo from "./foo";\n';
    expect(importOf(src, "JarvisEvent", "js")).toEqual({ spec: "@superskill/protocol", imported: "JarvisEvent" });
    expect(importOf(src, "now", "js")).toEqual({ spec: "./clock.ts", imported: "iso" });
    expect(importOf(src, "Foo", "js")).toEqual({ spec: "./foo", imported: "default" });
    expect(importOf("from .models import User, Post as P\n", "P", "py")).toEqual({ spec: ".models", imported: "Post" });
  });

  it("finds declarations per language", () => {
    expect(findDeclarations("export const iso = () => 1;\n", "iso", "js")[0]).toMatchObject({ line: 1, col: 13 });
    expect(findDeclarations("x\nexport type JarvisEvent = z.infer<typeof S>;", "JarvisEvent", "js", { exportedOnly: true })[0]?.line).toBe(2);
    expect(findDeclarations("class A:\n    def run(self):\n        pass\n", "run", "py")[0]?.line).toBe(2);
    expect(findDeclarations("func (s *Server) Start() error {\n", "Start", "go")[0]?.line).toBe(1);
    expect(findDeclarations("type Server struct {\n", "Server", "go")[0]?.line).toBe(1);
    expect(findDeclarations("module A\n  def self.call(x)\n", "call", "rb")[0]?.line).toBe(2);
    expect(findDeclarations("pub(crate) async fn fetch() {}\nmacro_rules! hello {", "fetch", "rs")[0]?.line).toBe(1);
    expect(findDeclarations("macro_rules! hello {", "hello", "rs")[0]?.line).toBe(1);
  });

  it("jumps to the closest declaration above in the same file", () => {
    const src = "function a() {}\nconst x = 1;\nfunction b() {\n  const x = 2;\n  return x;\n}\n";
    expect(localDeclaration(src, "x", "js", 5)?.line).toBe(4);
    expect(localDeclaration(src, "a", "js", 5)?.line).toBe(1);
    expect(localDeclaration(src, "nope", "js", 5)).toBeNull();
  });

  it("follows re-exports and ranks search candidates", () => {
    expect(reexportsOf('export * from "./a";\nexport { X } from "./b";', "X")).toEqual(["./b", "./a"]);
    const ranked = searchCandidates(["src/a.ts", "src/event-bus.ts", "node_modules/x/eventBus.ts", "src/b.py"], "EventBus", "js", "src/a.ts");
    expect(ranked).toEqual(["src/event-bus.ts"]);
  });
});
