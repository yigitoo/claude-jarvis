// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The installers live in site/ (owned and tested there); they are served from the site root.
const INSTALLERS = ["install.sh", "install.ps1"];
const installerPath = (name) => fileURLToPath(new URL(`../../site/${name}`, import.meta.url));

/** Serves /install.sh and /install.ps1 in dev and copies them into dist on build. */
const installers = {
  name: "jarvis-installers",
  hooks: {
    "astro:server:setup": ({ server }) => {
      server.middlewares.use((req, res, next) => {
        const name = INSTALLERS.find((n) => req.url === `/${n}`);
        if (!name || !existsSync(installerPath(name))) return next();
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end(readFileSync(installerPath(name)));
      });
    },
    "astro:build:done": ({ dir, logger }) => {
      for (const name of INSTALLERS) {
        const from = installerPath(name);
        if (!existsSync(from)) throw new Error(`missing ${from}: the site must serve /${name}`);
        copyFileSync(from, fileURLToPath(new URL(name, dir)));
        logger.info(`copied site/${name} -> dist/${name}`);
      }
    },
  },
};

export default defineConfig({
  site: "https://jarvis.yigito.com",
  trailingSlash: "ignore",
  build: { format: "file", inlineStylesheets: "auto" },
  integrations: [installers],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      // The hero pill runs the app's own dot-scope simulation (pure modules, no DOM or React).
      alias: { "@pill": fileURLToPath(new URL("../jarvis-app/src/features/voice/pill", import.meta.url)) },
    },
    server: { fs: { allow: ["..", "../../site"] } },
  },
});
