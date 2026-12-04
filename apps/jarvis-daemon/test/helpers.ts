import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { JarvisEvent } from "@superskill/protocol";
import type { z, ZodTypeAny } from "zod";
import type { AgentAdapter, AgentDetection, AgentEvent, AgentRunInput } from "../src/agents/types.js";
import type { Clock } from "../src/util/clock.js";

export function tmpDir(prefix = "jarvis-test-"): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

export function makeWorkspace(root: string, name = "proj"): string {
  const p = join(root, name);
  mkdirSync(join(p, "src"), { recursive: true });
  return p;
}

export class FakeClock implements Clock {
  constructor(public t = Date.parse("2026-12-04T10:00:00.000Z")) {}
  now(): number {
    return this.t;
  }
  advance(ms: number): void {
    this.t += ms;
  }
}

export type Script = (input: AgentRunInput) => AsyncGenerator<AgentEvent>;

/** Scriptable stand-in for Claude Code: no network, no binaries. */
export class FakeAdapter implements AgentAdapter {
  readonly name = "Fake Claude";
  readonly supportsApprovals = true;
  readonly supportsResume = true;
  readonly inputs: AgentRunInput[] = [];

  constructor(
    private readonly script: Script,
    readonly id: AgentAdapter["id"] = "claude-code",
  ) {}

  async detect(): Promise<AgentDetection> {
    return { id: this.id, name: this.name, available: true, detail: "fake", supportsApprovals: true, supportsResume: true };
  }

  run(input: AgentRunInput): AsyncIterable<AgentEvent> {
    this.inputs.push(input);
    return this.script(input);
  }
}

/** Minimal SSE client over fetch streaming (EventSource cannot send headers). */
export async function openSse(url: string, headers: Record<string, string>): Promise<{ next: (pred?: (e: JarvisEvent) => boolean, timeoutMs?: number) => Promise<JarvisEvent>; ids: string[]; close: () => void }> {
  const ac = new AbortController();
  const res = await fetch(url, { headers, signal: ac.signal });
  if (!res.ok || !res.body) throw new Error(`SSE ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  const queue: JarvisEvent[] = [];
  const ids: string[] = [];
  let buf = "";
  let waiter = null as (() => void) | null;
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let idx: number;
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
          const id = block.split("\n").find((l) => l.startsWith("id:"))?.slice(3).trim();
          if (id) ids.push(id);
          if (data) queue.push(JSON.parse(data) as JarvisEvent);
          waiter?.();
        }
      }
    } catch {
      // aborted
    }
  })();
  async function next(pred: (e: JarvisEvent) => boolean = () => true, timeoutMs = 5000): Promise<JarvisEvent> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const i = queue.findIndex(pred);
      if (i >= 0) return queue.splice(0, i + 1).pop() as JarvisEvent;
      const left = deadline - Date.now();
      if (left <= 0) throw new Error("timed out waiting for SSE event");
      await new Promise<void>((r) => {
        waiter = r;
        setTimeout(r, Math.min(left, 100));
      });
    }
  }
  return { next, ids, close: () => ac.abort() };
}

/** Parse a JSON response with a schema (keeps tests strictly typed). */
export async function body<S extends ZodTypeAny>(res: Response | Promise<Response>, schema: S): Promise<z.infer<S>> {
  return schema.parse(await (await res).json()) as z.infer<S>;
}
