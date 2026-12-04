import { defineConfig } from "tsup";

export default defineConfig({
  entry: { cli: "src/cli.ts", index: "src/index.ts" },
  format: ["esm"],
  target: "node20",
  platform: "node",
  outDir: "dist",
  sourcemap: true,
  clean: true,
  splitting: true,
  // The protocol package ships TypeScript source; bundle it so dist runs on plain Node.
  noExternal: ["@superskill/protocol"],
});
