import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, ConfigStore } from "../src/config/config.js";
import { tmpDir } from "./helpers.js";

describe("a config.json that is not JSON", () => {
  it("is a ConfigError (503 config_invalid), not an opaque crash", () => {
    const store = new ConfigStore(join(tmpDir().dir, ".jarvis"));
    mkdirSync(dirname(store.paths.config), { recursive: true });
    writeFileSync(store.paths.config, "{ half saved");
    expect(() => store.get()).toThrow(ConfigError);
  });
});
