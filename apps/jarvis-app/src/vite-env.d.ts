/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

/** Material Icon Theme lookup tables, built by scripts/material-icons-plugin.ts. */
declare module "virtual:material-icons" {
  type Table = Record<string, string>;
  export const ICON_BASE: string;
  export const THEME: {
    file: string;
    folder: string;
    folderOpen: string;
    ext: Table;
    names: Table;
    folders: Table;
    icons: string[];
    light: { ext: Table; names: Table; folders: Table };
  };
}
