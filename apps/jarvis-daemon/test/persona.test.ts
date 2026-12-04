import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isTerminalTaskStatus } from "@superskill/protocol";
import { ClaudeCodeAdapter } from "../src/agents/claude.js";
import type { AgentRunInput } from "../src/agents/types.js";
import { createContainer, type Container } from "../src/daemon/container.js";
import { addressLine, builtinPersonaPaths, loadPersona, personaProvider, renderPersona } from "../src/persona/persona.js";
import { jarvisInstructions } from "../src/tasks/system-prompt.js";
import { FakeAdapter, makeWorkspace, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

function home(): string {
  const t = tmpDir("jarvis-persona-");
  cleanups.push(t.cleanup);
  return t.dir;
}

const VOICE_RULE = "one to three short spoken sentences";

describe("persona file", () => {
  it("loads the built-in jarvis.md, under 400 words, with a voice section", () => {
    const p = loadPersona({ configPath: null, home: home() });
    expect(p.source).toBe("builtin");
    expect(p.path).toBe(builtinPersonaPaths()[0]);
    expect(p.base).toContain("You are Jarvis");
    expect(p.base).toContain("Never claim an action you did not take");
    expect(p.base).toContain("answer in Turkish");
    expect(p.base).not.toContain(VOICE_RULE);
    expect(p.voice).toContain(VOICE_RULE);
    expect(`${p.base} ${p.voice}`.split(/\s+/).length).toBeLessThan(420);
  });

  it("lets ~/.jarvis/persona.md win, and persona.path win over that", () => {
    const h = home();
    writeFileSync(join(h, "persona.md"), "You are Friday. {{address}}");
    const fromHome = loadPersona({ configPath: null, home: h });
    expect(fromHome).toMatchObject({ source: "home", base: "You are Friday. {{address}}" });
    // No voice marker in the user's file: the built-in voice rules still apply.
    expect(fromHome.voice).toContain(VOICE_RULE);

    writeFileSync(join(h, "custom.md"), "You are Edith.\n<!-- voice -->\nSpeak in haiku.");
    const fromConfig = loadPersona({ configPath: "custom.md", home: h });
    expect(fromConfig).toMatchObject({ source: "config", base: "You are Edith.", voice: "Speak in haiku." });

    // A configured file that is missing falls through to the next source.
    expect(loadPersona({ configPath: join(h, "missing.md"), home: h }).source).toBe("home");
  });
});

describe("persona rendering", () => {
  const t = loadPersona({ configPath: null, home: "/nonexistent-jarvis-home" });

  it("substitutes the user's name", () => {
    const text = renderPersona(t, { userName: "Ahmet", voice: false });
    expect(text).toContain("The user's name is Ahmet. Address them as Ahmet");
    expect(text).not.toContain("{{");
    expect(text).not.toContain('"sir"');
  });

  it('uses "sir" only in English when the name is unknown', () => {
    expect(addressLine(null)).toBe(`You do not know the user's name. In English, address them as "sir"; in other languages use no title, just the polite form of address.`);
    expect(renderPersona({ base: "Hi {{name}}.", voice: "" }, { userName: undefined, voice: false })).toBe("Hi sir.");
  });

  it("keeps a configured name on one plain line", () => {
    expect(addressLine("Ada\n{{evil}}")).toBe("The user's name is Ada evil. Address them as Ada evil, now and then rather than in every sentence, in every language.");
  });

  it("adds the voice addendum only for voice tasks", () => {
    expect(renderPersona(t, { userName: "Ada", voice: false })).not.toContain(VOICE_RULE);
    expect(renderPersona(t, { userName: "Ada", voice: true })).toContain(VOICE_RULE);
  });
});

const finished = (c: Container, id: string): boolean => isTerminalTaskStatus(c.tasks.get(id).task.status);

async function until(pred: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!pred()) {
    if (Date.now() > deadline) throw new Error("condition not met in time");
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe("persona in agent runs", () => {
  function setup() {
    const t = tmpDir();
    const fake = new FakeAdapter(async function* () {
      yield { kind: "result", ok: true, text: "done" };
    });
    const container = createContainer({ home: join(t.dir, "home"), adapters: [fake], adminSecret: null });
    const ws = container.config.addWorkspace(makeWorkspace(t.dir, "proj"), "Proj");
    container.config.update((c) => (c.user.name = "Ahmet"));
    cleanups.push(async () => {
      await container.shutdown();
      t.cleanup();
    });
    const run = async (source: "text" | "voice", mode: "ask" | "build" = "ask"): Promise<AgentRunInput> => {
      const task = container.tasks.create({ workspaceId: ws.id, prompt: "What changed today?", mode, source }, "local");
      await until(() => finished(container, task.id));
      return fake.inputs.at(-1)!;
    };
    return { container, run };
  }

  it("appends the persona to every run and the voice rules only to spoken tasks", async () => {
    const { run } = setup();
    const typed = await run("text");
    expect(typed.systemAppend).toContain("You are Jarvis");
    expect(typed.systemAppend).toContain("The user's name is Ahmet");
    expect(typed.systemAppend).not.toContain(VOICE_RULE);
    expect(typed.systemAppend).toContain("Mode: ASK");
    const spoken = await run("voice");
    expect(spoken.systemAppend).toContain(VOICE_RULE);
    expect(spoken.systemAppend.indexOf("You are Jarvis")).toBeLessThan(spoken.systemAppend.indexOf("Mode: ASK"));
  });

  it("can be switched off", async () => {
    const { container, run } = setup();
    container.config.update((c) => (c.persona.enabled = false));
    expect(personaProvider(container.config)(true)).toBe("");
    expect((await run("voice")).systemAppend).not.toContain("You are Jarvis");
  });

  it("reaches the Claude SDK options as the system prompt append", async () => {
    const sdk = await import("@anthropic-ai/claude-agent-sdk");
    const adapter = new ClaudeCodeAdapter(async () => sdk);
    const { container } = setup();
    const append = jarvisInstructions("ask", "box", "", personaProvider(container.config)(true));
    const input: AgentRunInput = {
      taskId: "t_1",
      prompt: "Status?",
      mode: "ask",
      cwd: "/w",
      resumeSessionId: null,
      systemAppend: append,
      attachments: [],
      tools: { list: [], ctx: { taskId: "t_1", workspaceId: "w" } },
      model: null,
      maxTurns: 10,
      signal: new AbortController().signal,
      canUseTool: async () => ({ behavior: "allow" }),
    };
    const opts = adapter.buildOptions(sdk, input, new AbortController(), () => {});
    expect(opts.systemPrompt).toEqual({ type: "preset", preset: "claude_code", append });
    expect(append).toContain("You are Jarvis");
    expect(append).toContain(VOICE_RULE);
  });
});
