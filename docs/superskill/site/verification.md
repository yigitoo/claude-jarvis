# Verification evidence (2026-12-04)

Each command below was run after the last code change, and its observed result is recorded.

| Command | Where | Result |
|---|---|---|
| `bun test` | apps/jarvis-site | 7 pass, 0 fail, 166 expect() calls |
| `bun run build` (`astro check && astro build`) | apps/jarvis-site | `- 0 errors`, build Complete, installers copied into dist |
| `html-validate dist/index.html dist/404.html` | apps/jarvis-site | no errors |
| `node skills/ui-taste/scripts/slop-scan.mjs apps/jarvis-site/src` | root | Slop score 0, clean |
| Browser QA (see [qa.md](qa.md)) | dist over HTTP | 26 PASS, 0 FAIL |
| `npm run typecheck` | root | exit 0 |
| `npm test` | root | exit 0 (269 tests: 266 pass, 0 fail; plus 4 pass, 0 fail) |
| `npm run build` | root | exit 0 |
| `node scripts/check-links.mjs` | root | 268 files, 144 internal links, 0 broken |
| `node scripts/check-skills.mjs` | root | ok |

Isolation: apps/jarvis-site has its own `bun.lock` and `node_modules`. The root `package.json` workspaces are an explicit list without the site. The root `package-lock.json` changed only in that workspaces field. The root `node_modules` was repaired after an early Bun run polluted it: 0 packages missing and 0 mismatched against the lock.
