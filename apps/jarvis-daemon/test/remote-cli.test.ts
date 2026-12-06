import { describe, expect, it } from "vitest";
import { parseConnectArgs, tunnelArgs } from "../src/cli/commands/connect.js";
import { parseRunArgs, remoteRunArgv } from "../src/cli/commands/run.js";
import { UsageError } from "../src/cli/io.js";

describe("jarvis run", () => {
  it("takes flags anywhere and the rest as the task", () => {
    expect(parseRunArgs(["fix", "--mode", "build", "the", "tests", "-p", "api"])).toEqual({ prompt: "fix the tests", project: "api", mode: "build", agent: null, on: null, wait: true, continueFrom: null });
    expect(parseRunArgs(["-c", "last", "and", "a", "test"]).continueFrom).toBe("last");
    expect(remoteRunArgv(parseRunArgs(["--continue", "t1", "go"]))).toContain("--continue");
    expect(() => parseRunArgs(["--mode", "yolo", "x"])).toThrow(UsageError);
    expect(() => parseRunArgs(["--mode", "ask"])).toThrow(UsageError);
  });

  it("forwards the same command to the server", () => {
    const o = parseRunArgs(["--on", "vps", "deploy it; rm -rf /", "--no-wait"]);
    expect(o.on).toBe("vps");
    expect(remoteRunArgv(o)).toEqual(["jarvis", "run", "deploy it; rm -rf /", "--mode", "ask", "--no-wait"]);
  });
});

describe("jarvis connect", () => {
  it("forwards only to the server's loopback, from this computer's loopback", () => {
    expect(parseConnectArgs(["vps"])).toEqual({ host: "vps", localPort: 17777, open: true });
    expect(() => parseConnectArgs(["-oProxyCommand=x"])).toThrow(UsageError);
    expect(() => parseConnectArgs(["vps", "--local-port", "80"])).toThrow(UsageError);
    const args = tunnelArgs("vps", 17777, 7777);
    expect(args).toContain("127.0.0.1:17777:127.0.0.1:7777");
    expect(args.slice(-2)).toEqual(["--", "vps"]);
  });
});
