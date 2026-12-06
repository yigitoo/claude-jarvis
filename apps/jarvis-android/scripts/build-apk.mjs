#!/usr/bin/env node
// Builds the Jarvis Android debug APK (and runs the JVM unit tests first).
//
//   node scripts/build-apk.mjs                     -> dist/jarvis-debug.apk
//   node scripts/build-apk.mjs --install           -> also `adb install -r` on the connected phone
//   node scripts/build-apk.mjs --unit-tests-only   -> JVM unit tests only
//
// Needs JDK 17+ and an Android SDK with platform android-36 and build-tools. Nothing is installed
// by this script: when something is missing it prints the command to install it and stops.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = join(here, "..");
const project = join(pkg, "android");
const args = new Set(process.argv.slice(2));
const PLATFORM = "android-36";

function fail(lines) {
  console.error(["", ...lines, ""].join("\n"));
  process.exit(1);
}

function javaHome() {
  if (process.env.JAVA_HOME && existsSync(join(process.env.JAVA_HOME, "bin", "java"))) return process.env.JAVA_HOME;
  if (platform() === "darwin") {
    try {
      return execFileSync("/usr/libexec/java_home", ["-v", "17+"], { encoding: "utf8" }).trim();
    } catch {
      /* fall through */
    }
  }
  const r = spawnSync("java", ["-version"], { encoding: "utf8" });
  return r.status === 0 ? null : undefined; // null: java on PATH without a JAVA_HOME
}

function javaMajor(home) {
  const bin = home ? join(home, "bin", "java") : "java";
  const r = spawnSync(bin, ["-version"], { encoding: "utf8" });
  const m = /version "(\d+)(?:\.(\d+))?/.exec(`${r.stderr}${r.stdout}`);
  if (!m) return 0;
  return m[1] === "1" ? Number(m[2]) : Number(m[1]);
}

function sdkHome() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    join(homedir(), platform() === "darwin" ? "Library/Android/sdk" : "Android/Sdk"),
  ];
  return candidates.find((p) => p && existsSync(join(p, "platforms")));
}

const jdk = javaHome();
if (jdk === undefined || javaMajor(jdk) < 17) {
  fail([
    "JDK 17 or newer is needed to build the APK.",
    "  macOS:  brew install --cask zulu@17     (or any JDK 17+, then set JAVA_HOME)",
    "  Linux:  sudo apt install openjdk-17-jdk",
  ]);
}

const sdk = sdkHome();
if (!sdk) {
  fail([
    "No Android SDK found (looked at $ANDROID_HOME, $ANDROID_SDK_ROOT and the default location).",
    "Install Android Studio, or only the command-line tools:",
    "  macOS:  brew install --cask android-commandlinetools",
    `          sdkmanager "platform-tools" "platforms;${PLATFORM}" "build-tools;36.0.0"`,
    "then set ANDROID_HOME to the SDK folder.",
  ]);
}
if (!existsSync(join(sdk, "platforms", PLATFORM))) {
  fail([`The Android SDK at ${sdk} has no ${PLATFORM}.`, `  sdkmanager "platforms;${PLATFORM}" "build-tools;36.0.0"`]);
}
const buildTools = existsSync(join(sdk, "build-tools")) ? readdirSync(join(sdk, "build-tools")) : [];
if (buildTools.length === 0) fail([`The Android SDK at ${sdk} has no build-tools.`, `  sdkmanager "build-tools;36.0.0"`]);

writeFileSync(join(project, "local.properties"), `sdk.dir=${sdk.replace(/\\/g, "\\\\")}\n`);

const env = { ...process.env, ANDROID_HOME: sdk };
if (jdk) env.JAVA_HOME = jdk;
const gradlew = join(project, platform() === "win32" ? "gradlew.bat" : "gradlew");
const tasks = args.has("--unit-tests-only") ? ["testDebugUnitTest"] : ["testDebugUnitTest", "assembleDebug"];
console.log(`Building with JDK ${jdk ?? "(PATH)"} and Android SDK ${sdk}: ${tasks.join(" ")}`);
const build = spawnSync(gradlew, tasks, { cwd: project, env, stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);
if (args.has("--unit-tests-only")) process.exit(0);

const built = join(project, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const dist = join(pkg, "dist");
mkdirSync(dist, { recursive: true });
const apk = join(dist, "jarvis-debug.apk");
copyFileSync(built, apk);
console.log(`\nAPK: ${apk}`);

if (args.has("--install")) {
  const adb = join(sdk, "platform-tools", platform() === "win32" ? "adb.exe" : "adb");
  if (!existsSync(adb)) fail(["adb not found.", `  sdkmanager "platform-tools"`]);
  const r = spawnSync(adb, ["install", "-r", apk], { stdio: "inherit" });
  process.exit(r.status ?? 1);
} else {
  console.log("Install it: copy the file to the phone and open it, or connect the phone with USB debugging on and run");
  console.log("  npm run apk:install -w apps/jarvis-android");
}
