import { JarvisDb } from "../src/db/database.js";
import { describe, expect, it } from "vitest";
import { GithubIssues, TodoStore } from "../src/projects/issues.js";

const res = (stdout: string, code = 0, stderr = "") => ({ code, stdout, stderr, timedOut: false, signal: null });

describe("to-do list", () => {
  it("keeps open items first, done ones after, per project", () => {
    const s = new TodoStore(new JarvisDb(":memory:"));
    const a = s.add("yigit", "p1", "Write the README");
    const b = s.add("yigit", "p1", "Fix login");
    s.add("yigit", "p2", "Other project");
    s.patch("yigit", "p1", a.id, { done: true });
    expect(s.list("yigit", "p1").map((t) => [t.title, t.done])).toEqual([
      ["Fix login", false],
      ["Write the README", true],
    ]);
    expect(s.patch("yigit", "p1", a.id, { done: false }).doneAt).toBeNull();
    s.remove("yigit", "p1", b.id);
    expect(s.list("yigit", "p1")).toHaveLength(1);
    s.forget("p1");
    expect(s.list("yigit", "p1")).toEqual([]);
    expect(s.list("yigit", "p2")).toHaveLength(1);
    expect(() => s.patch("yigit", "p2", "todo_nope", { done: true })).toThrow("To-do not found");
  });

  it("is each user's own: efe neither sees nor changes yigit's to-dos", () => {
    const s = new TodoStore(new JarvisDb(":memory:"));
    const t = s.add("yigit", "p1", "Private");
    expect(s.list("efe", "p1")).toEqual([]);
    expect(() => s.patch("efe", "p1", t.id, { done: true })).toThrow("To-do not found");
    expect(() => s.remove("efe", "p1", t.id)).toThrow("To-do not found");
    expect(s.list("yigit", "p1")).toHaveLength(1);
  });
});

describe("GitHub issues", () => {
  const ws = { id: "w", name: "w", path: "/x", repo: "yigitoo/jarvis" };

  it("lists a project's issues with gh", async () => {
    const calls: string[][] = [];
    const gh = new GithubIssues(async (cmd, args) => {
      calls.push([cmd, ...args]);
      return res(JSON.stringify([{ number: 7, title: "Crash on start", state: "OPEN", url: "https://github.com/yigitoo/jarvis/issues/7", author: { login: "efe" }, labels: [{ name: "bug", color: "d73a4a" }], comments: [{}, {}], updatedAt: "2026-12-06T10:00:00Z" }]));
    }, () => "gh");
    const list = await gh.list(ws, "open");
    expect(list).toMatchObject({ status: "ready", repo: "yigitoo/jarvis", issues: [{ number: 7, state: "open", author: "efe", comments: 2 }] });
    expect(calls[0]).toContain("--repo");
  });

  it("says when there is no repository or no gh", async () => {
    const none = new GithubIssues(async () => res("", 1), () => "gh");
    expect((await none.list({ id: "l", name: "l", path: "/nope" }, "open")).status).toBe("no-repo");
    const noGh = new GithubIssues(async () => res(""), () => null);
    expect((await noGh.list(ws, "open")).status).toBe("missing");
  });

  it("finds the repository of a server project over ssh", async () => {
    const gh = new GithubIssues(async (cmd) => (cmd === "ssh" ? res("git@github.com:Axion-Incorporation/axion-learn.git\n") : res("[]")), () => "gh");
    expect(await gh.repoOf({ id: "s", name: "s", path: "/home/y/a", host: "axion-prod" })).toBe("axion-incorporation/axion-learn");
  });

  it("creates and closes issues", async () => {
    const calls: string[][] = [];
    const gh = new GithubIssues(async (cmd, args) => (calls.push([cmd, ...args]), res("https://github.com/yigitoo/jarvis/issues/12\n")), () => "gh");
    expect(await gh.create(ws, "New bug", "")).toEqual({ number: 12, url: "https://github.com/yigitoo/jarvis/issues/12" });
    await gh.setState(ws, 12, "closed");
    expect(calls[1]!.slice(1, 4)).toEqual(["issue", "close", "12"]);
  });
});
