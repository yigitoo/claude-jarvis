import { ICON_BASE, THEME } from "virtual:material-icons";
import { cx } from "../../shared/lib/cx";
import "./fileIcons.css";

/**
 * File and folder icons from Material Icon Theme, looked up the way VS Code does: the exact file
 * name first, then the longest matching extension (`d.ts` before `ts`), else the plain file icon.
 */
const ICONS = new Set(THEME.icons);

function byExtension(lower: string, table: Record<string, string>): string | null {
  for (let i = lower.indexOf("."); i !== -1; i = lower.indexOf(".", i + 1)) {
    const hit = table[lower.slice(i + 1)];
    if (hit) return hit;
  }
  return null;
}

/** Icon id for a file in the dark set, and its light-theme variant when the theme has one. */
export function fileIconId(name: string): { dark: string; light: string | null } {
  const lower = name.toLowerCase();
  const dark = THEME.names[lower] ?? byExtension(lower, THEME.ext) ?? THEME.file;
  const light = THEME.light.names[lower] ?? byExtension(lower, THEME.light.ext);
  return { dark, light: light && light !== dark ? light : null };
}

/** Icon id for a folder, open or closed. Named folders (src, docs, .github) get their own. */
export function folderIconId(name: string, open: boolean): { dark: string; light: string | null } {
  const lower = name.toLowerCase();
  const pick = (base: string | undefined, fallback: string) => {
    if (!base) return fallback;
    const id = open ? `${base}-open` : base;
    return ICONS.has(id) ? id : base;
  };
  const dark = pick(THEME.folders[lower], open ? THEME.folderOpen : THEME.folder);
  const lightBase = THEME.light.folders[lower];
  const light = lightBase ? pick(lightBase, dark) : null;
  return { dark, light: light && light !== dark ? light : null };
}

function Svg({ ids, className, small }: { ids: { dark: string; light: string | null }; className?: string; small?: boolean }) {
  // A size in className wins over the default one (cx does not merge Tailwind classes).
  const size = /\bsize-/.test(className ?? "") ? "" : small ? "size-3.5" : "size-4";
  const img = (id: string, mode: string) => <img src={`${ICON_BASE}${id}.svg`} alt="" aria-hidden="true" draggable={false} loading="lazy" decoding="async" className={cx(size, "shrink-0 select-none", mode, className)} />;
  if (!ids.light) return img(ids.dark, "");
  return (
    <>
      {img(ids.dark, "mi-dark")}
      {img(ids.light, "mi-light")}
    </>
  );
}

/** The file's icon in the tree, tabs, quick open and @ mentions. */
export function FileIcon({ name, className, small }: { name: string; className?: string; small?: boolean }) {
  return <Svg ids={fileIconId(name)} className={className} small={small} />;
}

/** A folder's icon; named folders (src, docs, scripts, .github) get their own. */
export function FolderIcon({ name, open = false, className, small }: { name: string; open?: boolean; className?: string; small?: boolean }) {
  return <Svg ids={folderIconId(name, open)} className={className} small={small} />;
}
