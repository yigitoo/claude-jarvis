import { describe, expect, it } from "vitest";
import { openArgv, openTools } from "../src/system/open-tools.js";

describe("open_on_computer", () => {
  it("builds the open command without a shell", () => {
    expect(openArgv("darwin", { app: "WhatsApp" })).toEqual(["open", "-a", "WhatsApp"]);
    expect(openArgv("darwin", { url: "https://youtube.com" })).toEqual(["open", "https://youtube.com"]);
    expect(openArgv("darwin", { app: "Google Chrome", url: "https://x.com" })).toEqual(["open", "-a", "Google Chrome", "https://x.com"]);
    expect(openArgv("linux", { url: "https://x.com" })).toEqual(["xdg-open", "https://x.com"]);
  });

  it("refuses paths, flags and non-web urls", () => {
    expect(typeof openArgv("darwin", { app: "/bin/sh" })).toBe("string");
    expect(typeof openArgv("darwin", { app: "-n Calculator" })).toBe("string");
    expect(typeof openArgv("darwin", { url: "file:///etc/passwd" })).toBe("string");
    expect(typeof openArgv("darwin", {})).toBe("string");
  });

  it("runs the opener and reports the result", async () => {
    const ran: string[][] = [];
    const [tool] = openTools("darwin", async (argv) => void ran.push([...argv]));
    const out = await tool!.run({ app: "WhatsApp" }, { taskId: "t_1" } as never);
    expect(out.isError).toBeFalsy();
    expect(ran).toEqual([["open", "-a", "WhatsApp"]]);
  });
});
