// Tests for hooks/guard.mjs. Run: node --test hooks/
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { describe, test } from "node:test"
import { fileURLToPath } from "node:url"
import { evaluate, parsePatterns } from "./guard.mjs"

const GUARD = fileURLToPath(new URL("./guard.mjs", import.meta.url))
const CTX = {
  cwd: "/work/app",
  home: "/home/dev",
  tmpdir: "/var/folders/xy/T",
  branch: () => "feature",
  defaultBranch: () => "main",
  mode: "tiered",
}
const decide = (command, ctx = {}) => evaluate(command, { ...CTX, ...ctx })?.level ?? "allow"

function table(expected, commands, ctx) {
  describe(`must ${expected}`, () => {
    for (const command of commands) test(command, () => assert.equal(decide(command, ctx), expected))
  })
}

table("deny", [
  // recursive delete of /, ~ or $HOME, however it is wrapped
  "rm -rf /",
  "rm -rf /*",
  "rm -rf ~",
  "rm -rf ~/",
  "rm -rf $HOME",
  'rm -rf "${HOME}"',
  "rm -fr ~/*",
  "rm --no-preserve-root -rf /",
  "rm -rf /usr",
  "rm -rf ~/.ssh",
  "rm -rf /tmp/../etc",
  "sudo rm -rf /",
  "sudo -u root rm -rf /",
  "env FOO=1 rm -rf ~",
  "timeout 10 rm -rf ~",
  'bash -c "rm -rf ~"',
  "zsh -lc 'rm -rf $HOME'",
  `sh -c 'bash -c "rm -rf /"'`,
  'eval "rm -rf ~"',
  "echo hi && rm -rf ~",
  "false || rm -rf ~",
  "ls; rm -rf ~",
  "echo $(rm -rf ~)",
  "echo `rm -rf ~`",
  "(cd ~ && rm -rf .)",
  "cd / && rm -rf *",
  "echo ~ | xargs rm -rf ~",
  "find ~ -delete",
  "find / -name '*.log' -exec rm {} +",
  // disk wipes
  "dd if=/dev/zero of=/dev/disk2 bs=1m",
  "sudo dd if=img.iso of=/dev/sda",
  "mkfs.ext4 /dev/sdb1",
  "mkfs -t ext4 /dev/sdb1",
  "echo x > /dev/sda",
  "cat img | sudo tee /dev/sdb",
  "chmod -R 777 /",
  // force-push to the remote default branch
  "git push --force origin main",
  "git push -f origin master",
  "git push origin +main",
  "git push --force origin HEAD:main",
  "git push --force origin feature:refs/heads/main",
  "git -C ../repo push -f origin main",
  "git push --force --all origin",
])

table("ask", [
  // the cases the old guard allowed (bash -c "rm -rf ~" is in the deny table)
  'sh -c "git reset --hard"',
  "rm -rf ~/projects",
  "find . -delete",
  "git checkout -- .",
  "git push origin --delete main",
  "git branch -D x",
  "git stash drop",
  "dropdb prod",
  "redis-cli FLUSHALL",
  'psql -c "DELETE FROM users"',
  "prisma migrate reset --force",
  "aws s3 rm s3://b --recursive",
  "docker system prune -af",
  // deletes outside the scratch allowlist
  "rm -rf src",
  "rm -rf .",
  "rm -rf *",
  "rm ~/notes.txt",
  "rm -rf ../other",
  "rm -rf build/../src",
  "rm -rf $DIR/",
  "rm -rf /tmp",
  "rm -rf /etc/nginx",
  "(cd /tmp/x); rm -rf foo",
  "cd $SOMEWHERE && rm -rf cache",
  "find . -name '*.orig' -delete",
  "find src -type f -exec rm -f {} \\;",
  "find . -name x | xargs rm -rf",
  "rsync -a --delete src/ /srv/www/",
  "rsync -a --delete src/ host:/srv/www/",
  "shred -u secrets.txt",
  "unlink /etc/hosts",
  // git that throws away work or rewrites history
  "git reset --hard",
  "git reset --hard origin/main",
  "timeout 30 git reset --hard",
  "nohup bash -lc 'git stash drop'",
  "git clean -fdx",
  "git clean -f",
  "git restore src/app.ts",
  "git restore --staged --worktree .",
  "git checkout HEAD~1 -- package.json",
  "git checkout -f main",
  "git checkout .",
  "git switch --discard-changes main",
  "git stash clear",
  "git branch -d -f old",
  "git push origin :feature",
  "git push --force origin feature",
  "git push origin +feature",
  "git push --force-with-lease origin main",
  "git push --mirror backup",
  "git worktree remove --force ../wt",
  "git filter-branch --tree-filter 'rm -f x' HEAD",
  "git filter-repo --path secrets --invert-paths",
  "git reflog expire --expire=now --all",
  "bfg --delete-files id_rsa",
  "env -S 'git branch -D x'",
  // databases
  'psql -c "TRUNCATE users"',
  'mysql -e "DROP TABLE users"',
  'echo "DELETE FROM users;" | psql',
  "psql <<SQL\nDELETE FROM users;\nSQL",
  "psql app <<< 'truncate table sessions'",
  `node -e "db.exec('DROP TABLE x')"`,
  "redis-cli -n 2 flushdb",
  "sudo -u postgres dropdb app",
  "npx prisma migrate reset",
  "prisma db push --accept-data-loss",
  "rails db:drop",
  "bin/rails db:reset",
  "python manage.py flush",
  "supabase db reset",
  "alembic downgrade base",
  // cloud, cluster, containers
  "kubectl delete pod x",
  "terraform destroy",
  "terraform apply -destroy",
  "pulumi destroy",
  "aws ec2 terminate-instances --instance-ids i-1",
  "aws s3 rb s3://b --force",
  "aws s3 sync . s3://b --delete",
  "gcloud compute instances delete vm1",
  "az group delete -n rg",
  "helm uninstall app",
  "gh repo delete me/app",
  "heroku pg:reset DATABASE",
  "docker rm -f web",
  "docker volume rm data",
  "docker image prune -a",
  "docker compose down -v",
])

table("allow", [
  // the benign commands from the brief
  "rm -rf node_modules",
  "rm -rf dist",
  "git push",
  "git reset --soft HEAD~1",
  "ls",
  "npm test",
  "git checkout -b x",
  "git branch -d merged",
  'psql -c "DELETE FROM t WHERE id=1"',
  "rm /tmp/x",
  // scratch deletes
  "rm -rf ./build/",
  "rm -rf apps/web/.next packages/*/dist",
  "rm -rf coverage .turbo .cache",
  "rm -rf target",
  "rm -rf node_modules && npm ci",
  "cd packages/a && rm -rf dist",
  "rm -rf /tmp/build-123",
  "rm -rf /var/tmp/x",
  'rm -rf "$TMPDIR/foo"',
  "rm -rf /var/folders/xy/T/run-1",
  "rm -rf ~/.cache/pip",
  'd=$(mktemp -d) && rm -rf "$d"',
  'tmp="$(mktemp)"; rm -f $tmp',
  'rm -rf "$(mktemp -d)"',
  "cd /tmp && rm -rf scratch",
  "rm file.txt",
  "rm -f src/old.ts",
  "find node_modules -name '*.md' -delete",
  "find /tmp/x -type f -delete",
  "rsync -a --delete src/ dist/",
  "rsync -an --delete src/ /srv/www/",
  // everyday git
  "git status",
  "git diff --stat",
  "git log --oneline -20",
  "git log --format='%H' | head -1",
  "git add -A && git commit -m 'drop table users from the docs; rm -rf ~ example'",
  "git push -u origin feature",
  "git push origin feature",
  "git push --force-with-lease origin feature",
  "git push --dry-run --force origin main",
  "git push --tags",
  "git fetch --prune",
  "git pull --rebase",
  "git rebase main",
  "git reset HEAD file.ts",
  "git checkout main",
  "git switch -c y",
  "git restore --staged file.ts",
  "git stash",
  "git stash pop",
  "git clean -n",
  "git worktree remove ../wt",
  "git branch -a",
  // everyday tooling
  "ls -la",
  "ls 2>&1 | head",
  "npm run build",
  "npm install",
  "npm ci",
  "npx tsc --noEmit",
  "node --test hooks/",
  "cargo clean",
  "make clean",
  "prisma migrate dev",
  "prisma generate",
  "redis-cli ping",
  "psql -c 'SELECT * FROM users'",
  "grep -rn 'DROP TABLE' src",
  "rg 'rm -rf /'",
  "echo 'rm -rf ~'",
  'echo "a; rm -rf ~"',
  "cat <<EOF > notes.md\nrm -rf ~\nEOF",
  "echo $(git rev-parse HEAD)",
  "export X=1",
  "for f in *.ts; do echo $f; done",
  "command -v rm",
  "which rm",
  "find . -name '*.ts'",
  "find . -type f | xargs grep foo",
  "cat package.json | jq .scripts",
  "mkdir -p build && cp x build/",
  "chmod +x script.sh",
  "sudo apt-get install -y jq",
  "docker ps",
  "docker build -t app .",
  "docker compose up -d",
  "docker compose down",
  "docker rm old-container",
  "kubectl get pods",
  "kubectl delete pod x --dry-run=client",
  "terraform plan",
  "terraform plan -destroy",
  "aws s3 ls",
  "aws s3 cp a.txt s3://b/a.txt",
  "aws s3 rm s3://b --recursive --dryrun",
  "gh pr create --fill",
  "gh pr view 1",
  "bash scripts/build.sh",
  "bash -c 'npm test && npm run lint'",
])

describe("default branch", () => {
  test("bare force-push while on main is denied", () => assert.equal(decide("git push --force", { branch: () => "main" }), "deny"))
  test("bare force-push while on a feature branch asks", () => assert.equal(decide("git push -f"), "ask"))
  test("origin/HEAD naming another branch is protected too", () => {
    assert.equal(decide("git push --force origin trunk", { defaultBranch: () => "trunk" }), "deny")
  })
  test("unknown branch still asks", () => assert.equal(decide("git push --force", { branch: () => null }), "ask"))
})

describe("project patterns", () => {
  const patterns = parsePatterns("# comment\n\nvercel .*--prod\ndeny: ^make nuke\n[invalid(\n")
  test("parse skips comments, blanks and invalid regexes", () => assert.equal(patterns.length, 2))
  test("a pattern adds an ask", () => assert.equal(decide("vercel deploy --prod", { patterns }), "ask"))
  test("a deny: pattern adds a deny", () => assert.equal(decide("make nuke", { patterns }), "deny"))
  test("patterns never suppress a baseline rule", () => {
    const loose = parsePatterns("ask: rm -rf\n.*")
    assert.equal(decide("rm -rf ~", { patterns: loose }), "deny")
  })
})

describe("modes", () => {
  test("ask mode turns a deny into ask", () => assert.equal(decide("rm -rf ~", { mode: "ask" }), "ask"))
  test("deny mode turns an ask into deny", () => assert.equal(decide("git reset --hard", { mode: "deny" }), "deny"))
})

describe("hook I/O contract", () => {
  const run = (input, env = {}) => spawnSync(process.execPath, [GUARD], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    env: { ...process.env, SUPERSKILL_GUARD: "tiered", ...env },
    encoding: "utf8",
  })
  const bash = (command) => ({ tool_name: "Bash", tool_input: { command }, cwd: "/tmp" })

  test("prints a PreToolUse deny decision", () => {
    const r = run(bash("rm -rf ~"))
    assert.equal(r.status, 0)
    const out = JSON.parse(r.stdout)
    assert.equal(out.hookSpecificOutput.hookEventName, "PreToolUse")
    assert.equal(out.hookSpecificOutput.permissionDecision, "deny")
    assert.match(out.hookSpecificOutput.permissionDecisionReason, /superskill guard blocked/)
  })
  test("prints an ask decision", () => {
    assert.equal(JSON.parse(run(bash("git reset --hard")).stdout).hookSpecificOutput.permissionDecision, "ask")
  })
  test("prints nothing for a safe command", () => assert.equal(run(bash("npm test")).stdout, ""))
  test("SUPERSKILL_GUARD=off disables it", () => assert.equal(run(bash("rm -rf ~"), { SUPERSKILL_GUARD: "off" }).stdout, ""))
  test("ignores other tools", () => assert.equal(run({ tool_name: "Edit", tool_input: { file_path: "x" } }).stdout, ""))
  test("fails open on bad input", () => {
    const r = run("not json")
    assert.equal(r.status, 0)
    assert.equal(r.stdout, "")
  })
  test("--test prints the decision", () => {
    const r = spawnSync(process.execPath, [GUARD, "--test", "rm -rf ~"], { encoding: "utf8", env: { ...process.env, SUPERSKILL_GUARD: "tiered" } })
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, "deny")
  })
})
