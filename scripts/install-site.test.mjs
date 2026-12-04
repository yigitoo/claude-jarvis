// Tests for the site installers (site/install.sh, site/install.ps1).
//   node --test scripts/install-site.test.mjs
// Static checks always run. The end-to-end install (clone + npm ci + build into a temp
// HOME) runs only with JARVIS_INSTALL_E2E=1, because it takes ~30s with a warm npm cache.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SH = join(root, "site", "install.sh");
const PS1 = join(root, "site", "install.ps1");
const which = (cmd) => (process.env.PATH ?? "").split(delimiter).map((d) => join(d, cmd)).find((p) => existsSync(p)) ?? null;
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", timeout: 600_000, ...opts });

test("install.sh parses as POSIX sh", () => {
  const r = run("sh", ["-n", SH]);
  assert.equal(r.status, 0, r.stderr);
});

test("install.sh passes shellcheck (when installed)", (t) => {
  const sc = process.env.SHELLCHECK ?? which("shellcheck");
  if (!sc) return t.skip("shellcheck not installed");
  const r = run(sc, ["-s", "sh", SH]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("install.ps1 parses (when pwsh is installed)", (t) => {
  const pwsh = which("pwsh");
  if (!pwsh) return t.skip("pwsh not installed");
  const cmd = `$e=$null; [void][System.Management.Automation.Language.Parser]::ParseFile('${PS1.replace(/'/g, "''")}', [ref]$null, [ref]$e); if ($e.Count) { $e | ForEach-Object { $_.ToString() }; exit 1 }`;
  const r = run(pwsh, ["-NoProfile", "-NonInteractive", "-Command", cmd]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("both installers only run on the last line, and never use funnel or sudo", () => {
  const sh = readFileSync(SH, "utf8");
  const ps = readFileSync(PS1, "utf8");
  assert.equal(sh.trimEnd().split("\n").pop(), 'main "$@"');
  assert.equal(ps.trimEnd().split("\n").pop(), "Install-Jarvis @args");
  for (const [name, src] of [["install.sh", sh], ["install.ps1", ps]]) {
    assert.doesNotMatch(src, /funnel/i, `${name} mentions funnel`);
    assert.doesNotMatch(src, /Set-ExecutionPolicy|RunAs/i, `${name} changes policy or elevates`);
    // sudo appears only inside printed hints (echo "sudo ..."), never as a command.
    for (const line of src.split("\n")) {
      if (/^\s*sudo\b/.test(line) || /[;&|]\s*sudo\b/.test(line.replace(/"[^"]*"/g, ""))) assert.fail(`${name} runs sudo: ${line}`);
    }
  }
});

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "jarvis-install-"));
  const home = join(dir, "home");
  mkdirSync(home);
  return { dir, home, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("a truncated download runs nothing", () => {
  const src = readFileSync(SH, "utf8");
  const s = sandbox();
  try {
    for (const frac of [0.2, 0.5, 0.8, 0.99]) {
      const cut = join(s.dir, "cut.sh");
      writeFileSync(cut, src.slice(0, Math.floor(src.length * frac)));
      run("sh", [cut, "--yes"], { env: { PATH: process.env.PATH, HOME: s.home, JARVIS_ALLOW_ROOT: "1" } });
      assert.deepEqual(readdirSync(s.home), [], `cut at ${frac} touched HOME`);
    }
  } finally {
    s.cleanup();
  }
});

test("refuses to run as root without JARVIS_ALLOW_ROOT", () => {
  const s = sandbox();
  try {
    const bin = join(s.dir, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "id"), "#!/bin/sh\necho 0\n");
    chmodSync(join(bin, "id"), 0o755);
    const r = run("sh", [SH, "--yes"], { env: { PATH: `${bin}${delimiter}${process.env.PATH}`, HOME: s.home } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Do not run this as root/);
    assert.deepEqual(readdirSync(s.home), []);
  } finally {
    s.cleanup();
  }
});

test("end to end: install, re-run, uninstall", { skip: process.env.JARVIS_INSTALL_E2E === "1" ? false : "set JARVIS_INSTALL_E2E=1" }, () => {
  const s = sandbox();
  const env = {
    PATH: process.env.PATH,
    HOME: s.home,
    LANG: "C.UTF-8",
    npm_config_cache: process.env.npm_config_cache ?? join(homedir(), ".npm"),
    JARVIS_REPO: root,
    JARVIS_REF: "HEAD",
    JARVIS_ALLOW_ROOT: "1",
  };
  const app = join(s.home, ".jarvis", "app");
  const shim = join(s.home, ".local", "bin", "jarvis");
  const version = JSON.parse(readFileSync(join(root, "apps", "jarvis-daemon", "package.json"), "utf8")).version;
  try {
    let t0 = Date.now();
    let r = run("sh", [SH, "--yes", "--no-onboard"], { env });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    console.log(`first install: ${Math.round((Date.now() - t0) / 1000)}s`);
    assert.ok(existsSync(join(app, "apps", "jarvis-app", "dist", "index.html")), "PWA built");
    assert.equal(run(shim, ["--version"], { env }).stdout.trim(), version);
    assert.match(r.stdout, /not on your PATH/);
    assert.match(r.stdout, /fish_add_path/);
    assert.equal((readFileSync(join(s.home, ".jarvis", "config.json"), { flag: "a+" }), (0o777 & (spawnSync("stat", ["-c", "%a", join(s.home, ".jarvis")], { encoding: "utf8" }).stdout.trim() === "700" ? 0 : 1))), 0, "~/.jarvis is 700");

    t0 = Date.now();
    r = run("sh", [SH, "--yes", "--no-onboard"], { env });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    console.log(`re-run: ${Math.round((Date.now() - t0) / 1000)}s`);
    assert.match(r.stdout, /Dependencies up to date/);
    assert.equal(run(shim, ["--version"], { env }).stdout.trim(), version);

    r = run("sh", [SH, "--uninstall", "--yes"], { env });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(!existsSync(app), "app dir removed");
    assert.ok(!existsSync(shim), "launcher removed");
    assert.ok(existsSync(join(s.home, ".jarvis")), "config kept without asking");
  } finally {
    s.cleanup();
  }
});
