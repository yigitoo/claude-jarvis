import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ArtifactService } from "../src/artifacts/artifact-service.js";
import { ArtifactStore } from "../src/artifacts/artifact-store.js";
import { BrainStore } from "../src/brain/brain-store.js";
import { EventBus } from "../src/events/bus.js";
import { JARVIS_TOOL_NAMES, jarvisTools } from "../src/mcp/jarvis-tools.js";
import { buildMcpServer } from "../src/mcp/stdio.js";
import { tmpDir } from "./helpers.js";

async function connect() {
  const t = tmpDir();
  const bus = new EventBus();
  const artifacts = new ArtifactService(new ArtifactStore(join(t.dir, "artifacts")), bus);
  const brain = new BrainStore(join(t.dir, "brain"));
  const server = buildMcpServer(jarvisTools({ brain, artifacts }), { taskId: "t_1", workspaceId: "w" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    const content = r.content as Array<{ type: string; text: string }>;
    return { isError: r.isError === true, text: content[0]?.text ?? "" };
  };
  return { client, call, bus, brain, artifacts, ...t };
}

describe("jarvis MCP server", () => {
  it("exposes exactly the contract tool names", async () => {
    const { client, cleanup } = await connect();
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual(["brain_backlinks", "brain_get", "brain_put", "brain_search", "show_artifact"]);
    expect(Object.values(JARVIS_TOOL_NAMES).sort()).toEqual(names);
    cleanup();
  });

  it("brain_put / brain_search / brain_get / brain_backlinks work end to end", async () => {
    const { call, cleanup } = await connect();
    await call("brain_put", { slug: "projects/acme", body: "# Acme\nBilling service." });
    await call("brain_put", { slug: "decisions/queue", title: "Use SQS", body: "For [[projects/acme]] use SQS." });
    expect(JSON.parse((await call("brain_search", { query: "sqs" })).text)[0].slug).toBe("decisions/queue");
    expect(JSON.parse((await call("brain_get", { slug: "projects/acme" })).text).backlinks).toEqual(["decisions/queue"]);
    expect(JSON.parse((await call("brain_backlinks", { slug: "projects/acme" })).text)).toEqual(["decisions/queue"]);
    expect((await call("brain_get", { slug: "missing" })).isError).toBe(true);
    expect((await call("brain_put", { slug: "../x", body: "y" })).isError).toBe(true);
    cleanup();
  });

  it("show_artifact creates, then updates in place with id, and emits events", async () => {
    const { call, bus, artifacts, cleanup } = await connect();
    const seen: string[] = [];
    bus.subscribe((e) => seen.push(e.type));
    const first = JSON.parse((await call("show_artifact", { title: "Sales", kind: "table", content: { columns: ["m", "n"], rows: [["jan", 1]] } })).text);
    expect(first.version).toBe(1);
    const second = JSON.parse((await call("show_artifact", { id: first.id, title: "Sales", kind: "table", content: { columns: ["m", "n"], rows: [["feb", 2]] }, placement: "focus" })).text);
    expect(second).toMatchObject({ id: first.id, version: 2 });
    expect(artifacts.get(first.id)?.artifact).toMatchObject({ taskId: "t_1", placement: "focus" });
    expect(seen).toEqual(["artifact.updated", "artifact.updated"]);
    expect((await call("show_artifact", { title: "Bad", kind: "chart", content: { data: { url: "http://x" } } })).isError).toBe(true);
    cleanup();
  });
});
