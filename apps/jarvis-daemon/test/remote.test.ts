import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ConfigStore } from "../src/config/config.js";
import { GithubRepos } from "../src/remote/github.js";
import { checkServer, forwardableEnv, parseProbe, parseSshConfigHosts, remoteClaudeArgv, remoteCommand, shQuote, sshArgs } from "../src/remote/ssh.js";
import type { RunResult } from "../src/speech/process.js";
import { tmpDir } from "./helpers.js";

const ok = (stdout: string, code = 0, stderr = ""): RunResult => ({ code, signal: null, stdout, stderr, timedOut: false });
/** What /bin/sh makes of a quoted string: proves the quoting survives a real shell. */
const sh = (cmd: string): string => execFileSync("/bin/sh", ["-c", cmd], { encoding: "utf8" });

describe("ssh command building", () => {
  it("quotes anything, including quotes and $()", () => {
    for (const s of ["plain", "it's", "$(rm -rf /)", "a b\tc", "`x`", "'"]) expect(sh(`printf %s ${shQuote(s)}`)).toBe(s);
  });

  it("cds into the project and keeps every argument intact", () => {
    const t = tmpDir();
    try {
      const dir = join(t.dir, "my app's");
      mkdirSync(dir);
      const cmd = remoteCommand(dir, ["sh", "-c", 'printf "%s|%s" "$(pwd -P)" "$X"'], { X: "a b", "bad-key": "y" });
      expect(cmd).not.toContain("bad-key");
      const [pwd, x] = sh(cmd).split("|");
      expect(pwd!.endsWith("my app's")).toBe(true);
      expect(x).toBe("a b");
    } finally {
      t.cleanup();
    }
  });

  it("never lets a host become an ssh option", () => {
    expect(() => sshArgs("-oProxyCommand=x", "true")).toThrow();
    const args = sshArgs("box", "true");
    expect(args.indexOf("--")).toBe(args.indexOf("box") - 1);
    expect(args).toContain("BatchMode=yes");
  });

  it("maps the SDK's local command to the server's claude", () => {
    expect(remoteClaudeArgv("/x/claude-agent-sdk-darwin-arm64/claude", ["--output-format", "stream-json"])).toEqual(["claude", "--output-format", "stream-json"]);
    expect(remoteClaudeArgv("/usr/bin/node", ["/x/cli.js", "--verbose"])).toEqual(["claude", "--verbose"]);
  });

  it("forwards SDK markers but no credentials", () => {
    expect(forwardableEnv({ CLAUDE_CODE_ENTRYPOINT: "sdk-ts", CLAUDE_CODE_OAUTH_TOKEN: "s", ANTHROPIC_API_KEY: "k", HOME: "/h" })).toEqual({ CLAUDE_CODE_ENTRYPOINT: "sdk-ts" });
  });

  it("reads concrete hosts from ~/.ssh/config", () => {
    expect(parseSshConfigHosts("Host *\n  User x\nHost web db\nhost   prod-1\nHost !bad web\n")).toEqual(["web", "db", "prod-1"]);
  });
});

describe("checkServer", () => {
  it("reports reachable folders, the absolute path and the agents found", async () => {
    expect(parseProbe("motd\n__jarvis_ok__\ndir:/home/me/app\nagent:codex\n")).toEqual({ reached: true, agents: ["codex"], path: "/home/me/app" });
    const r = await checkServer("box", "~/app", async () => ok("__jarvis_ok__\ndir:/home/me/app\nagent:claude-code\n"));
    expect(r).toEqual({ ok: true, detail: "Connected to box.", agents: ["claude-code"], path: "/home/me/app" });
  });

  it("explains a missing folder, a refused key and a timeout", async () => {
    expect((await checkServer("box", "/nope", async () => ok("__jarvis_nodir__\n", 3))).detail).toMatch(/doesn't exist/);
    expect((await checkServer("box", "/a", async () => ok("", 255, "deploy@box: Permission denied (publickey).\n"))).detail).toMatch(/ssh-copy-id/);
    expect((await checkServer("box", "/a", async () => ({ ...ok(""), timedOut: true }))).ok).toBe(false);
  });
});

describe("GithubRepos", () => {
  const setup = () => {
    const t = tmpDir();
    const config = new ConfigStore(join(t.dir, "home"));
    config.init();
    return { t, config };
  };

  it("lists repositories newest first and marks the cloned ones", async () => {
    const { t, config } = setup();
    try {
      const run = async (_bin: string, args: readonly string[]) =>
        args[0] === "api"
          ? ok("octo\n")
          : ok(JSON.stringify([
              { nameWithOwner: "octo/old", description: "", isPrivate: false, updatedAt: "2026-01-01T00:00:00Z" },
              { nameWithOwner: "octo/new", description: "New", isPrivate: true, updatedAt: "2026-06-01T00:00:00Z" },
            ]));
      const gh = new GithubRepos(config, run, () => "/bin/gh");
      const r = await gh.list();
      expect(r.account).toBe("octo");
      expect(r.repos.map((x) => x.repo)).toEqual(["octo/new", "octo/old"]);
      expect(r.repos[1]!.description).toBeNull();
      expect(await new GithubRepos(config, run, () => null).list()).toMatchObject({ status: "missing" });
      expect(await new GithubRepos(config, async () => ok("", 1), () => "/bin/gh").list()).toMatchObject({ status: "signed-out" });
    } finally {
      t.cleanup();
    }
  });

  it("asks gh once for requests close together, and again after a failure", async () => {
    const { t, config } = setup();
    try {
      let calls = 0;
      let fail = true;
      const run = async (_bin: string, args: readonly string[]) => {
        calls++;
        if (args[0] === "api") return ok(args[1] === "user" ? "octo\n" : "");
        return fail ? ok("", 1) : ok("[]");
      };
      const gh = new GithubRepos(config, run, () => "/bin/gh");
      await expect(gh.list()).rejects.toThrow();
      fail = false;
      await gh.list();
      const after = calls;
      await gh.list();
      expect(calls).toBe(after);
      // Past the cache window the last answer comes back at once; gh runs again behind it.
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + 3 * 60_000);
      expect((await gh.list()).status).toBe("ready");
      expect(calls).toBeGreaterThan(after);
      vi.useRealTimers();
    } finally {
      t.cleanup();
    }
  });

  it("adds the repositories of your organizations and skips one that refuses", async () => {
    const { t, config } = setup();
    try {
      const repo = (n: string, d: string) => ({ nameWithOwner: n, description: null, isPrivate: true, updatedAt: d });
      const run = async (_bin: string, args: readonly string[]) => {
        if (args[0] === "api") return args[1] === "user" ? ok("octo\n") : ok("acme\nlocked\n");
        const owner = args[2]?.startsWith("--") ? null : args[2];
        if (owner === "locked") return ok("", 1);
        if (owner === "acme") return ok(JSON.stringify([repo("acme/api", "2026-05-01T00:00:00Z")]));
        return ok(JSON.stringify([repo("octo/site", "2026-04-01T00:00:00Z")]));
      };
      const r = await new GithubRepos(config, run, () => "/bin/gh").list();
      expect(r.owners).toEqual(["octo", "acme", "locked"]);
      expect(r.repos.map((x) => x.repo)).toEqual(["acme/api", "octo/site"]);
    } finally {
      t.cleanup();
    }
  });

  it("recognises GitHub remotes in both URL forms", () => {
    expect(GithubRepos.repoOfRemote("https://github.com/Octo/App.git\n")).toBe("octo/app");
    expect(GithubRepos.repoOfRemote("git@github.com:octo/app")).toBe("octo/app");
    expect(GithubRepos.repoOfRemote("https://gitlab.com/octo/app.git")).toBeNull();
  });

  it("clones into ~/.jarvis/repos once and reuses the project after", async () => {
    const { t, config } = setup();
    try {
      const calls: string[][] = [];
      const run = async (_bin: string, args: readonly string[]) => {
        calls.push([...args]);
        mkdirSync(join(args[3]!, ".git"), { recursive: true });
        return ok("");
      };
      const gh = new GithubRepos(config, run, () => "/bin/gh");
      const first = await gh.clone("octo/app");
      expect(first.created).toBe(true);
      expect(first.workspace).toMatchObject({ name: "app", repo: "octo/app", path: join(config.paths.home, "repos", "octo", "app") });
      const again = await gh.clone("Octo/App");
      expect(again).toMatchObject({ created: false, workspace: { id: first.workspace.id } });
      expect(calls).toHaveLength(1);
    } finally {
      t.cleanup();
    }
  });
});
