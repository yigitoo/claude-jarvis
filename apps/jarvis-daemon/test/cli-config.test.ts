import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { configCommand } from "../src/cli/commands/config.js";
import { UsageError, type CliIO } from "../src/cli/io.js";
import { ConfigStore } from "../src/config/config.js";
import { tmpDir } from "./helpers.js";

function setup() {
  const out: string[] = [];
  const io: CliIO = { out: (l = "") => void out.push(l), err: (l) => void out.push(l), stdin: async () => "" };
  const config = new ConfigStore(join(tmpDir().dir, ".jarvis"));
  return { out, ctx: { io, config }, config };
}

describe("jarvis config set (nested keys)", () => {
  it("sets user.name, trimmed, so an agent can configure it without the interactive wizard", async () => {
    const { ctx, config, out } = setup();
    expect(await configCommand(["set", "user.name", "  Yiğit  "], ctx)).toBe(0);
    expect(config.get().user.name).toBe("Yiğit");
    expect(out.at(-1)).toBe('user.name = "Yiğit"');
  });

  it("sets speech.language and keeps the rest of the speech section", async () => {
    const { ctx, config } = setup();
    const before = config.get().speech;
    await configCommand(["set", "speech.language", "tr"], ctx);
    expect(config.get().speech).toEqual({ ...before, language: "tr" });
  });

  it("rejects an invalid name and unknown nested keys", async () => {
    const { ctx } = setup();
    await expect(configCommand(["set", "user.name", "x".repeat(65)], ctx)).rejects.toThrow();
    await expect(configCommand(["set", "user.email", "a@b"], ctx)).rejects.toThrow(UsageError);
  });
});

describe("jarvis config set weather", () => {
  it("geocodes a city name and saves the place with its coordinates", async () => {
    const { ctx, config, out } = setup();
    const geocode = async (name: string) => (name === "Ankara" ? { name: "Ankara", latitude: 39.92, longitude: 32.85 } : null);
    expect(await configCommand(["set", "weather", "Ankara"], ctx, geocode)).toBe(0);
    expect(config.get().weather).toEqual({ place: "Ankara", latitude: 39.92, longitude: 32.85 });
    expect(out.at(-1)).toBe("weather = Ankara (39.92, 32.85)");
  });

  it("takes coordinates and a name without a lookup", async () => {
    const { ctx, config } = setup();
    const geocode = async () => {
      throw new Error("should not be called");
    };
    await configCommand(["set", "weather", "38.42,27.14", "İzmir"], ctx, geocode);
    expect(config.get().weather).toEqual({ place: "İzmir", latitude: 38.42, longitude: 27.14 });
  });

  it("says so when no place matches, and keeps the old one", async () => {
    const { ctx, config } = setup();
    const before = config.get().weather;
    await expect(configCommand(["set", "weather", "Nowhereville"], ctx, async () => null)).rejects.toThrow(UsageError);
    expect(config.get().weather).toEqual(before);
  });
});
