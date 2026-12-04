#!/usr/bin/env node
// Copies MediaPipe's WASM runtime and the gesture model into public/vendor/mediapipe so the
// app serves them itself: no CDN at runtime, works offline once cached. Runs before dev/build.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "public", "vendor", "mediapipe");
const require = createRequire(import.meta.url);
// The package exports only its bundles; resolve one and take its folder.
const pkgDir = dirname(require.resolve("@mediapipe/tasks-vision"));

const WASM_FILES = ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_nosimd_internal.js", "vision_wasm_nosimd_internal.wasm"];
const MODEL = {
  url: "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
  file: "gesture_recognizer.task",
  sha256: "97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482",
};

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const exists = (p) => stat(p).then(() => true, () => false);

async function vendorWasm() {
  await mkdir(join(outDir, "wasm"), { recursive: true });
  for (const f of WASM_FILES) await copyFile(join(pkgDir, "wasm", f), join(outDir, "wasm", f));
}

async function vendorModel() {
  const target = join(outDir, MODEL.file);
  if ((await exists(target)) && sha256(await readFile(target)) === MODEL.sha256) return "cached";
  const res = await fetch(MODEL.url);
  if (!res.ok) throw new Error(`model download failed: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha256(buf) !== MODEL.sha256) throw new Error("model checksum mismatch; refusing to vendor it");
  await writeFile(target, buf);
  return "downloaded";
}

await vendorWasm();
try {
  console.log(`mediapipe: wasm copied, model ${await vendorModel()}`);
} catch (e) {
  // Gestures degrade to "unavailable" in the UI; everything else still builds.
  console.warn(`mediapipe: ${e.message}. Gesture control will be unavailable in this build.`);
}
