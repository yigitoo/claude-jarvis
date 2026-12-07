import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { mapClaudeMessage } from "../src/agents/claude-mapper.js";
import { ClaudeCodeAdapter } from "../src/agents/claude.js";
import { CodexAdapter } from "../src/agents/codex.js";
import { GeminiAdapter } from "../src/agents/gemini.js";
import { OpencodeAdapter } from "../src/agents/opencode.js";
import { AgentRegistry, UnknownAgentError } from "../src/agents/registry.js";
import type { AgentRunInput } from "../src/agents/types.js";
import { newRunState } from "../src/agents/cli-adapter.js";
import { FakeAdapter } from "./helpers.js";

const fixture = (name: string): string[] => readFileSync(join(__dirname, "fixtures", name), "utf8").split("\n");

function input(over: Partial<AgentRunInput> = {}): AgentRunInput {
  return {
    taskId: "t_1",
    prompt: "do it",
    mode: "build",
    cwd: "/w",
    resumeSessionId: null,
    systemAppend: "",
    attachments: [],
    tools: { list: [], ctx: { taskId: "t_1", workspaceId: "w" } },
    model: null,
    maxTurns: 10,
    signal: new AbortController().signal,
    canUseTool: async () => ({ behavior: "allow" }),
    ...over,
  };
}

describe("agent registry", () => {
  const empty = async function* () {};
  it("selects the requested agent or the configured default", () => {
    const claude = new FakeAdapter(empty, "claude-code");
    const codex = new FakeAdapter(empty, "codex");
    let def: "claude-code" | "codex" = "claude-code";
    const reg = new AgentRegistry([claude, codex], () => def);
    expect(reg.select(undefined)).toBe(claude);
    expect(reg.select("codex")).toBe(codex);
    def = "codex";
    expect(reg.select(undefined)).toBe(codex);
    expect(() => reg.select("gemini")).toThrow(UnknownAgentError);
  });

  it("marks the default in detectAll", async () => {
    const reg = new AgentRegistry([new FakeAdapter(empty, "claude-code"), new FakeAdapter(empty, "codex")], () => "codex");
    const infos = await reg.detectAll();
    expect(infos.find((i) => i.id === "codex")?.isDefault).toBe(true);
    expect(infos.find((i) => i.id === "claude-code")?.isDefault).toBe(false);
  });
});

describe("claude SDK message mapping", () => {
  const msgs = JSON.parse(readFileSync(join(__dirname, "fixtures", "claude-messages.json"), "utf8")) as SDKMessage[];
  const events = msgs.flatMap(mapClaudeMessage);

  it("maps init, text, tool use/result and result with usage", () => {
    expect(events[0]).toEqual({ kind: "session", sessionId: "sess-1" });
    expect(events).toContainEqual({ kind: "text", text: "Let me look." });
    expect(events).toContainEqual({ kind: "tool", toolUseId: "toolu_1", tool: "Bash", input: { command: "npm test" } });
    expect(events).toContainEqual({ kind: "tool_result", toolUseId: "toolu_1", ok: true, summary: "5 passed" });
    expect(events).toContainEqual({ kind: "result", ok: true, text: "All tests pass.", usage: { inputTokens: 1500, outputTokens: 300, costUsd: 0.0123, durationMs: 4200 } });
  });

  it("drops subagent prose and maps error results", () => {
    expect(events.some((e) => e.kind === "text" && e.text === "subagent chatter")).toBe(false);
    expect(events.at(-1)).toMatchObject({ kind: "result", ok: false, error: "Stopped: reached the max turn limit." });
  });

  it("builds SDK options: hooks + canUseTool, settings sources, jarvis MCP server, ask-mode tools", async () => {
    const sdk = await import("@anthropic-ai/claude-agent-sdk");
    const adapter = new ClaudeCodeAdapter(async () => sdk);
    const opts = adapter.buildOptions(sdk, input({ mode: "ask", resumeSessionId: "sess-1", systemAppend: "X" }), new AbortController(), () => {});
    expect(opts.permissionMode).toBe("default");
    expect(opts.settingSources).toEqual(["user", "project", "local"]);
    expect(opts.resume).toBe("sess-1");
    expect(opts.tools).toEqual(["Read", "Grep", "Glob", "WebSearch", "WebFetch", "Skill", "TodoWrite"]);
    expect(opts.systemPrompt).toEqual({ type: "preset", preset: "claude_code", append: "X" });
    expect(Object.keys(opts.mcpServers ?? {})).toEqual(["jarvis"]);
    expect(opts.hooks?.PreToolUse).toHaveLength(1);
    const denied = await opts.canUseTool?.("Bash", { command: "x" }, { signal: new AbortController().signal, toolUseID: "t" } as never);
    expect(denied).toMatchObject({ behavior: "allow" });
  });

  it("turns on Claude in Chrome only for local, non read-only runs that ask for it", async () => {
    const sdk = await import("@anthropic-ai/claude-agent-sdk");
    const adapter = new ClaudeCodeAdapter(async () => sdk);
    const on = (o: Parameters<typeof input>[0]) => adapter.buildOptions(sdk, input(o), new AbortController(), () => {}).extraArgs;
    expect(on({ mode: "build", browser: true })).toEqual({ chrome: null });
    expect(on({ mode: "build" })).toBeUndefined();
    expect(on({ mode: "ask", browser: true })).toBeUndefined();
    expect(on({ mode: "build", browser: true, host: "devbox" })).toBeUndefined();
  });

  it("passes Jarvis's own effort level instead of inheriting the Claude Code setting", async () => {
    const sdk = await import("@anthropic-ai/claude-agent-sdk");
    const adapter = new ClaudeCodeAdapter(async () => sdk);
    const effort = (o: Parameters<typeof input>[0]) => adapter.buildOptions(sdk, input(o), new AbortController(), () => {}).effort;
    expect(effort({ mode: "build", effort: "low" })).toBe("low");
    expect(effort({ mode: "build" })).toBeUndefined();
  });
});

describe("claude sign-in refused (api_retry recorded from a real run against a 401 API)", () => {
  // scripts in docs/jarvis/e2e-real-run-2026-12-04.md: Claude Code 2.1.336 via the Agent SDK,
  // ANTHROPIC_API_KEY=sk-ant-invalid, an API that answers every request with authentication_error.
  const retries = readFileSync(join(__dirname, "fixtures", "recorded", "claude-sdk-401-api-retry.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as SDKMessage);

  it("lets the first credential retry through (an OAuth token may be refreshed) and fails on the second", () => {
    expect(mapClaudeMessage(retries[0]!)).toEqual([]);
    const [ev] = mapClaudeMessage(retries[1]!);
    expect(ev).toMatchObject({ kind: "result", ok: false });
    expect(ev?.kind === "result" && ev.error).toMatch(/can't use its sign-in.*HTTP 401, authentication_failed.*\/login.*ANTHROPIC_API_KEY/);
  });

  it("ignores retries of transient errors", () => {
    const overloaded = { ...retries[2], error: "overloaded", error_status: 529 } as SDKMessage;
    expect(mapClaudeMessage(overloaded)).toEqual([]);
  });

  it("ends the run with that error and aborts Claude Code instead of waiting out its retries", async () => {
    const sdk = await import("@anthropic-ai/claude-agent-sdk");
    let aborted: AbortSignal | undefined;
    const query = (({ options }: { options: { abortController: AbortController } }) => {
      aborted = options.abortController.signal;
      return (async function* () {
        yield { type: "system", subtype: "init", session_id: "s-401" };
        for (const r of retries) yield r;
        // Claude Code would keep retrying with backoff; this only ends when aborted.
        await new Promise((res) => aborted?.addEventListener("abort", res));
      })();
    }) as unknown as typeof sdk.query;
    const adapter = new ClaudeCodeAdapter(async () => ({ ...sdk, query }));
    const events = [];
    for await (const ev of adapter.run(input())) events.push(ev);
    expect(events.map((e) => e.kind)).toEqual(["session", "result"]);
    expect(events[1]).toMatchObject({ ok: false, error: expect.stringMatching(/can't use its sign-in/) });
    expect(aborted?.aborted).toBe(true);
  });
});

describe("codex adapter", () => {
  const codex = new CodexAdapter();
  it("maps recorded `codex exec --json` output", () => {
    const state = newRunState();
    const events = codex.mapOutput(fixture("codex-exec.jsonl"), state);
    expect(events[0]).toEqual({ kind: "session", sessionId: "0199a213-81c0-7800-8aa1-bbab2a035a53" });
    expect(events).toContainEqual({ kind: "tool", toolUseId: "item_1", tool: "Bash", input: { command: "bash -lc ls" } });
    expect(events.filter((e) => e.kind === "tool" && e.toolUseId === "item_1")).toHaveLength(1);
    expect(events).toContainEqual({ kind: "tool_result", toolUseId: "item_1", ok: true, summary: "README.md\nsrc\n" });
    expect(events).toContainEqual(expect.objectContaining({ kind: "tool", tool: "Edit", input: expect.objectContaining({ file_path: "src/login.ts" }) }));
    expect(events).toContainEqual({ kind: "text", text: "Added the login page." });
    expect(codex.finish(state, 0, "", false, 10)).toMatchObject({ ok: true, text: "Added the login page.", usage: { inputTokens: 24763, outputTokens: 122 } });
  });

  it("uses a read-only sandbox for ask and never bypasses approvals", () => {
    const ask = codex.command(input({ mode: "ask" }), "codex", "p");
    expect(ask.args).toEqual(expect.arrayContaining(["exec", "--json", "-s", "read-only", "-C", "/w", "-"]));
    const build = codex.command(input({ mode: "build" }), "codex", "p");
    expect(build.args).toContain("workspace-write");
    const plan = codex.command(input({ mode: "plan" }), "codex", "p");
    expect(plan.args).toContain("read-only");
    expect(plan.args).not.toContain("workspace-write");
    const resume = codex.command(input({ resumeSessionId: "abc" }), "codex", "p");
    expect(resume.args.slice(0, 2)).toEqual(["exec", "resume"]);
    expect(resume.args).toContain("abc");
    for (const c of [ask, build, resume]) {
      expect(c.args.join(" ")).not.toMatch(/danger|bypass|yolo|full-auto/);
      expect(c.stdin).toBe("p");
    }
  });

  it("reports turn failures", () => {
    const state = newRunState();
    codex.mapOutput(['{"type":"turn.failed","error":{"message":"quota exceeded"}}'], state);
    expect(codex.finish(state, 1, "", false, 1)).toMatchObject({ ok: false, error: "quota exceeded" });
  });
});

describe("gemini adapter", () => {
  const gemini = new GeminiAdapter();
  it("maps recorded stream-json output", () => {
    const state = newRunState();
    const events = gemini.mapOutput(fixture("gemini-stream.jsonl"), state);
    expect(events[0]).toEqual({ kind: "session", sessionId: "5b1c2d3e-0000-4000-8000-000000000001" });
    expect(events).toContainEqual({ kind: "tool", toolUseId: "tool-1", tool: "list_directory", input: { dir_path: "." } });
    expect(events).toContainEqual({ kind: "tool_result", toolUseId: "tool-1", ok: true, summary: "README.md src" });
    expect(gemini.finish(state, 0, "", false, 1)).toMatchObject({ ok: true, text: "There are two entries.", usage: { inputTokens: 1000, outputTokens: 200, durationMs: 2500 } });
  });

  it("maps modes to plan/auto_edit and never yolo", () => {
    expect(gemini.command(input({ mode: "ask" }), "gemini", "p").args).toEqual(expect.arrayContaining(["--approval-mode", "plan", "-o", "stream-json"]));
    const b = gemini.command(input({ resumeSessionId: "s1" }), "gemini", "p").args;
    expect(b).toEqual(expect.arrayContaining(["--approval-mode", "auto_edit", "--resume", "s1"]));
    expect(b.join(" ")).not.toMatch(/yolo|-y\b/);
    expect(gemini.command(input({ mode: "plan" }), "gemini", "p").args).toEqual(expect.arrayContaining(["--approval-mode", "plan"]));
  });
});

describe("opencode adapter (experimental)", () => {
  const oc = new OpencodeAdapter();
  it("maps recorded --format json output", () => {
    const state = newRunState();
    const events = oc.mapOutput(fixture("opencode-run.jsonl"), state);
    expect(events.filter((e) => e.kind === "session")).toEqual([{ kind: "session", sessionId: "ses_abc123" }]);
    expect(events).toContainEqual({ kind: "tool", toolUseId: "call_1", tool: "bash", input: { command: "ls" } });
    expect(events).toContainEqual({ kind: "tool_result", toolUseId: "call_1", ok: true, summary: "README.md" });
    expect(oc.finish(state, 0, "", false, 1)).toMatchObject({ ok: true, text: "Two files.", usage: { inputTokens: 900, outputTokens: 50, costUsd: 0.0012 } });
  });

  it("uses the read-only plan agent for ask and never --auto", () => {
    const ask = oc.command(input({ mode: "ask", resumeSessionId: "ses_1" }), "opencode", "p").args;
    expect(ask).toEqual(expect.arrayContaining(["run", "--format", "json", "--agent", "plan", "--session", "ses_1"]));
    expect(oc.command(input(), "opencode", "p").args).not.toContain("--auto");
    expect(oc.command(input({ mode: "plan" }), "opencode", "p").args).toEqual(expect.arrayContaining(["--agent", "plan"]));
  });
});

describe("cli adapters when the binary is missing", () => {
  it("fail the run with a clear message instead of throwing", async () => {
    const codex = new CodexAdapter();
    codex.resolveBinary = () => null;
    const out = [];
    for await (const e of codex.run(input())) out.push(e);
    expect(out).toEqual([{ kind: "result", ok: false, text: "", error: expect.stringContaining("not installed") }]);
    expect((await codex.detect()).available).toBe(false);
  });
});
