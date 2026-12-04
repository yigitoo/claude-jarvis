// Crops the real app screenshots in docs/jarvis/screenshots into the webp files the page shows.
// Run after the app screenshots change: `bun run shots`. Output is committed (public/shots), so the
// site build itself needs no image tooling.
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const SRC = join(import.meta.dir, "../../../docs/jarvis/screenshots");
const OUT = join(import.meta.dir, "../public/shots");
mkdirSync(OUT, { recursive: true });

interface Shot {
  name: string;
  src: string; // file stem without -dark/-light
  crop?: { left: number; top: number; width: number; height: number };
  width: number; // output width, px (2x the CSS width it is shown at)
}

const SHOTS: Shot[] = [
  { name: "approvals", src: "app-phone-approvals", width: 786 },
  { name: "voice", src: "app-voice-pill-phone", width: 786 },
  { name: "brain", src: "app-phone-brain-page", width: 786 },
  { name: "gestures", src: "app-phone-gestures", width: 786 },
  // The desktop split: task with its four artifacts, and the chart open beside it.
  { name: "reports", src: "app-desktop-task-report-split", crop: { left: 634, top: 0, width: 2246, height: 1800 }, width: 1600 },
];

for (const shot of SHOTS) {
  for (const theme of ["dark", "light"] as const) {
    let img = sharp(join(SRC, `${shot.src}-${theme}.png`));
    if (shot.crop) img = img.extract(shot.crop);
    const out = join(OUT, `${shot.name}-${theme}.webp`);
    const info = await img.resize({ width: shot.width }).webp({ quality: 80, effort: 6 }).toFile(out);
    console.log(`${shot.name}-${theme}.webp ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)} KB`);
  }
}
