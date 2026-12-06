import { File, FileArchive, FileImage, FileLock, FileSpreadsheet, FileText, FileVideo, type LucideIcon } from "lucide-react";
import { cx } from "../../shared/lib/cx";

/** A language badge: short text on its own colour, as editors mark files (TS blue, GO cyan, RS orange). */
export interface LangBadge {
  text: string;
  /** Background, then text. Fixed brand-like colours: they read on both themes. */
  bg: string;
  fg: string;
}

const B = (text: string, bg: string, fg = "#fff"): LangBadge => ({ text, bg, fg });

const BY_EXT: Record<string, LangBadge> = {
  ts: B("TS", "#3178c6"),
  tsx: B("TSX", "#3178c6"),
  mts: B("TS", "#3178c6"),
  cts: B("TS", "#3178c6"),
  js: B("JS", "#f0db4f", "#1b1b1b"),
  jsx: B("JSX", "#f0db4f", "#1b1b1b"),
  mjs: B("JS", "#f0db4f", "#1b1b1b"),
  cjs: B("JS", "#f0db4f", "#1b1b1b"),
  py: B("PY", "#3572a5"),
  go: B("GO", "#00add8"),
  rs: B("RS", "#dea584", "#1b1b1b"),
  dart: B("DT", "#00b4ab"),
  swift: B("SW", "#f05138"),
  kt: B("KT", "#a97bff"),
  java: B("JV", "#b07219"),
  rb: B("RB", "#cc342d"),
  php: B("PHP", "#777bb4"),
  c: B("C", "#555555"),
  h: B("H", "#555555"),
  cc: B("C++", "#f34b7d"),
  cpp: B("C++", "#f34b7d"),
  hpp: B("H++", "#f34b7d"),
  cs: B("C#", "#178600"),
  lua: B("LUA", "#000080"),
  sh: B("SH", "#4eaa25"),
  zsh: B("SH", "#4eaa25"),
  bash: B("SH", "#4eaa25"),
  sql: B("SQL", "#e38c00"),
  html: B("<>", "#e34c26"),
  htm: B("<>", "#e34c26"),
  css: B("CSS", "#663399"),
  scss: B("SCSS", "#c6538c"),
  vue: B("VUE", "#41b883"),
  svelte: B("SV", "#ff3e00"),
  astro: B("AST", "#ff5d01"),
  json: B("{}", "#cbcb41", "#1b1b1b"),
  jsonc: B("{}", "#cbcb41", "#1b1b1b"),
  yaml: B("YML", "#cb171e"),
  yml: B("YML", "#cb171e"),
  toml: B("TML", "#9c4121"),
  md: B("MD", "#519aba"),
  mdx: B("MDX", "#519aba"),
  graphql: B("GQL", "#e10098"),
  proto: B("PB", "#6a7f9b"),
  tf: B("TF", "#7b42bc"),
  dockerfile: B("DK", "#2496ed"),
};

const BY_NAME: Record<string, LangBadge> = {
  dockerfile: BY_EXT.dockerfile!,
  makefile: B("MK", "#6d8086"),
  "go.mod": BY_EXT.go!,
  "go.sum": BY_EXT.go!,
  "cargo.toml": BY_EXT.rs!,
  "pubspec.yaml": BY_EXT.dart!,
  "package.json": B("NPM", "#cb3837"),
};

/** The badge for a file name, or null when it is not a language or config file. */
export function langBadge(name: string): LangBadge | null {
  const lower = name.toLowerCase();
  if (BY_NAME[lower]) return BY_NAME[lower]!;
  const ext = lower.includes(".") ? lower.slice(lower.lastIndexOf(".") + 1) : "";
  return BY_EXT[ext] ?? null;
}

/** A plain icon for the files that are not code: images, sheets, archives, documents. */
export function plainFileIcon(name: string): LucideIcon {
  if (/\.(png|jpe?g|gif|webp|svg|ico|heic)$/i.test(name)) return FileImage;
  if (/\.(mp4|mov|webm|mkv)$/i.test(name)) return FileVideo;
  if (/\.(xlsx?|csv|tsv|numbers)$/i.test(name)) return FileSpreadsheet;
  if (/\.(zip|tar|gz|tgz|rar|7z)$/i.test(name)) return FileArchive;
  if (/\.(lock|pem|key)$|^\.env/i.test(name)) return FileLock;
  if (/\.(txt|rst|pdf|docx?|rtf)$/i.test(name)) return FileText;
  return File;
}

/** The file's mark in the tree, tabs and quick open: a language badge, else a plain icon. */
export function FileIcon({ name, className, small }: { name: string; className?: string; small?: boolean }) {
  const badge = langBadge(name);
  if (!badge) {
    const Icon = plainFileIcon(name);
    return <Icon className={cx(small ? "size-3.5" : "size-4", "shrink-0 text-subtle", className)} strokeWidth={1.75} aria-hidden="true" />;
  }
  return (
    <span
      aria-hidden="true"
      className={cx("inline-flex shrink-0 items-center justify-center rounded-[3px] px-[2px] font-mono leading-none font-bold tracking-tight", small ? "h-3 min-w-3.5 text-[6.5px]" : "h-3.5 min-w-4 text-[7.5px]", className)}
      style={{ background: badge.bg, color: badge.fg }}
    >
      {badge.text}
    </span>
  );
}
