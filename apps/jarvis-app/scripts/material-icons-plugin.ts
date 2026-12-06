import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";

/**
 * Material Icon Theme (MIT, github.com/material-extensions/vscode-material-icon-theme) for the code views.
 *
 * `virtual:material-icons` exports a trimmed copy of the theme's VS Code manifest (extensions, file
 * names, plain folder names, light-theme overrides) and the URL its SVGs are served under. The SVGs
 * themselves are copied into the build under a versioned folder, never inlined into the JS.
 */
const ID = "virtual:material-icons";
const RESOLVED = "\0" + ID;

interface Manifest {
  iconDefinitions: Record<string, { iconPath: string }>;
  fileExtensions: Record<string, string>;
  fileNames: Record<string, string>;
  folderNames: Record<string, string>;
  file: string;
  folder: string;
  folderExpanded: string;
  light?: { fileExtensions?: Record<string, string>; fileNames?: Record<string, string>; folderNames?: Record<string, string> };
}

export function materialIcons(): Plugin {
  const require = createRequire(import.meta.url);
  const pkgPath = require.resolve("material-icon-theme/package.json");
  const root = dirname(pkgPath);
  const version = (JSON.parse(readFileSync(pkgPath, "utf8")) as { version: string }).version;
  const manifest = JSON.parse(readFileSync(join(root, "dist", "material-icons.json"), "utf8")) as Manifest;
  const base = `assets/material-icons-${version}`;
  const svgOf = (id: string) => join(root, "dist", manifest.iconDefinitions[id]!.iconPath);
  // Dotted and underscored folder variants (.src, _src, __src__) roughly quadruple the table for little use.
  const plain = (m: Record<string, string> = {}) => Object.fromEntries(Object.entries(m).filter(([k]) => /^[a-z0-9]/.test(k)));
  const data = {
    file: manifest.file,
    folder: manifest.folder,
    folderOpen: manifest.folderExpanded,
    ext: manifest.fileExtensions,
    names: manifest.fileNames,
    folders: plain(manifest.folderNames),
    icons: Object.keys(manifest.iconDefinitions),
    light: { ext: manifest.light?.fileExtensions ?? {}, names: manifest.light?.fileNames ?? {}, folders: plain(manifest.light?.folderNames) },
  };
  let outBase = "/";

  return {
    name: "jarvis-material-icons",
    configResolved(c) {
      outBase = c.base;
    },
    resolveId: (id) => (id === ID ? RESOLVED : null),
    load(id) {
      if (id !== RESOLVED) return null;
      return `export const ICON_BASE = ${JSON.stringify(outBase + base + "/")};\nexport const THEME = ${JSON.stringify(data)};`;
    },
    configureServer(server) {
      server.middlewares.use(`/${base}/`, (req, res, next) => {
        const id = decodeURIComponent((req.url ?? "").replace(/^\//, "").replace(/\.svg(\?.*)?$/, ""));
        if (!manifest.iconDefinitions[id]) return next();
        res.setHeader("Content-Type", "image/svg+xml");
        res.end(readFileSync(svgOf(id)));
      });
    },
    generateBundle() {
      for (const id of Object.keys(manifest.iconDefinitions)) {
        this.emitFile({ type: "asset", fileName: `${base}/${id}.svg`, source: readFileSync(svgOf(id)) });
      }
    },
  };
}
