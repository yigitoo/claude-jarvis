import { beforeEach, describe, expect, it, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { ApiError } from "../../shared/api/errors";

const files = new Map<string, { content: string; hash: string }>();
const api = {
  readWorkspaceFile: vi.fn(async (_ws: string, path: string) => {
    const f = files.get(path);
    if (!f) throw new ApiError("http", "File not found", 404);
    return { path, content: f.content, size: f.content.length, modifiedAt: "2026-12-06T00:00:00.000Z", hash: f.hash };
  }),
  writeWorkspaceFile: vi.fn(async (_ws: string, body: { path: string; content: string; baseHash: string | null }) => {
    const f = files.get(body.path);
    if (f && f.hash !== body.baseHash) throw new ApiError("http", "Changed on the computer", 409);
    const hash = `h${Math.random()}`;
    files.set(body.path, { content: body.content, hash });
    return { path: body.path, content: body.content, size: body.content.length, modifiedAt: "2026-12-06T00:00:00.000Z", hash };
  }),
};
vi.mock("../../shared/api", async (orig) => ({ ...(await orig<object>()), api }));

const { openFile, getTabs, docOf, saveFile, closeTab, setDirty, reloadFile, recentFiles } = await import("./session");
const flush = () => new Promise((r) => setTimeout(r, 0));
const edit = (ws: string, path: string, text: string) => {
  const d = docOf(ws, path)!;
  d.state = EditorState.create({ doc: text });
  setDirty(ws, path, text !== d.saved);
};

describe("code session", () => {
  beforeEach(() => {
    files.clear();
    files.set("a.ts", { content: "one\n", hash: "h1" });
    for (const t of getTabs("w").tabs) closeTab("w", t.path);
  });

  it("opens a file once and focuses it again", async () => {
    openFile("w", "a.ts");
    openFile("w", "a.ts");
    await flush();
    expect(getTabs("w").tabs).toHaveLength(1);
    expect(getTabs("w")).toMatchObject({ active: "a.ts", tabs: [{ status: "ready", dirty: false }] });
    expect(api.readWorkspaceFile).toHaveBeenCalledTimes(1);
  });

  it("saves with the hash it opened at and clears dirty", async () => {
    openFile("w", "a.ts");
    await flush();
    edit("w", "a.ts", "two\n");
    expect(getTabs("w").tabs[0]!.dirty).toBe(true);
    await saveFile("w", "a.ts");
    expect(api.writeWorkspaceFile).toHaveBeenLastCalledWith("w", { path: "a.ts", content: "two\n", baseHash: "h1" });
    expect(getTabs("w").tabs[0]!.dirty).toBe(false);
  });

  it("flags a conflict when the file changed on disk, and can overwrite it", async () => {
    openFile("w", "a.ts");
    await flush();
    edit("w", "a.ts", "mine\n");
    files.set("a.ts", { content: "theirs\n", hash: "h2" });
    await expect(saveFile("w", "a.ts")).rejects.toThrow();
    expect(getTabs("w").tabs[0]!.conflict).toBe(true);
    await saveFile("w", "a.ts", true);
    expect(files.get("a.ts")!.content).toBe("mine\n");
    expect(getTabs("w").tabs[0]!.conflict).toBe(false);
  });

  it("reload drops local edits", async () => {
    openFile("w", "a.ts");
    await flush();
    edit("w", "a.ts", "mine\n");
    await reloadFile("w", "a.ts");
    expect(docOf("w", "a.ts")!.state).toBeNull();
    expect(getTabs("w").tabs[0]!.dirty).toBe(false);
  });

  it("shows a load error on the tab", async () => {
    openFile("w", "gone.ts");
    await flush();
    expect(getTabs("w").tabs.find((t) => t.path === "gone.ts")).toMatchObject({ status: "error", error: "File not found" });
  });
  it("remembers recently opened files, newest first, without repeats", async () => {
    files.set("b.ts", { content: "two\n", hash: "h2" });
    openFile("r", "a.ts");
    openFile("r", "b.ts");
    openFile("r", "a.ts");
    await flush();
    expect(recentFiles("r")).toEqual(["a.ts", "b.ts"]);
  });

});
