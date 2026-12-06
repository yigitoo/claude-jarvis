import { defineConfig } from "tsup";

export default defineConfig({
  entry: { cli: "src/cli.ts", index: "src/index.ts" },
  format: ["esm"],
  target: "node22",
  platform: "node",
  outDir: "dist",
  sourcemap: true,
  clean: true,
  splitting: true,
  // The protocol package ships TypeScript source; bundle it so dist runs on plain Node.
  noExternal: ["@superskill/protocol"],
  // Keep "node:" on builtins: node:sqlite exists only under that name, and a bare "sqlite" fails to load.
  removeNodeProtocol: false,
});
