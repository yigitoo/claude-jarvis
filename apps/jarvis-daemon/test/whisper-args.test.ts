import { describe, expect, it } from "vitest";
import { whisperServerArgs } from "../src/speech/whisper-server-engine.js";

describe("whisper-server arguments", () => {
  it("pins a fixed language at startup and leaves auto alone", () => {
    expect(whisperServerArgs(1, "/m.bin", null, "tr")).toEqual(["--host", "127.0.0.1", "--port", "1", "-m", "/m.bin", "-l", "tr"]);
    expect(whisperServerArgs(1, "/m.bin", null, "auto")).not.toContain("-l");
    expect(whisperServerArgs(1, "/m.bin", null)).not.toContain("-l");
  });
});
