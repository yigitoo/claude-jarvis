import { ConfigSchema } from "../../config/schema.js";
import { requireArg, UsageError, type CommandContext } from "../io.js";

const SETTABLE = ["name", "port", "publicUrl", "defaultAgent", "autoApproveMedium", "model", "maxTurns", "approvalTimeoutMs"] as const;
/** Nested keys, written as `section.field`: what you are called, and the dictation language (`auto`, `tr`, `en`, ...). */
const NESTED = ["user.name", "speech.language"] as const;
type Settable = (typeof SETTABLE)[number];
const USAGE = `usage: jarvis config get [key] | set <key> <value>   (keys: ${[...SETTABLE, ...NESTED, "weather"].join(", ")})`;

/** Geocoding for `config set weather <city>`: Open-Meteo's free search, first match. */
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
export type Geocode = (name: string) => Promise<{ name: string; latitude: number; longitude: number } | null>;
export const openMeteoGeocode: Geocode = async (name) => {
  const res = await fetch(`${GEOCODE_URL}?count=1&language=en&format=json&name=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Open-Meteo geocoding answered HTTP ${res.status}`);
  const body = (await res.json()) as { results?: { name: string; latitude: number; longitude: number }[] };
  const r = body.results?.[0];
  return r ? { name: r.name, latitude: r.latitude, longitude: r.longitude } : null;
};

function coerce(raw: string): unknown {
  if (raw === "null") return null;
  if (raw === "true" || raw === "false") return raw === "true";
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

export const configCommand = async (args: string[], { io, config }: CommandContext, geocode: Geocode = openMeteoGeocode): Promise<number> => {
  const [sub, key] = args;
  if (sub === "get" || sub === undefined) {
    const cfg = config.get();
    io.out(JSON.stringify(key ? cfg[key as keyof typeof cfg] : cfg, null, 2));
    return 0;
  }
  if (sub !== "set") throw new UsageError(USAGE);
  const k = requireArg(args, 1, USAGE);
  // "jarvis config set weather Ankara" (or "41.01,28.98 Istanbul"): where the HUD's weather is for.
  if (k === "weather") {
    const raw = args.slice(2).join(" ").trim();
    if (!raw) throw new UsageError("usage: jarvis config set weather <city> | <lat>,<lon> [name]");
    const coords = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)(?:\s+(.+))?$/.exec(raw);
    const place = coords ? { name: coords[3]?.trim() || raw.split(/\s+/)[0]!, latitude: Number(coords[1]), longitude: Number(coords[2]) } : await geocode(raw);
    if (!place) throw new UsageError(`No place called "${raw}" was found. Try "<lat>,<lon> <name>".`);
    const next = ConfigSchema.parse({ ...config.get(), weather: { place: place.name, latitude: place.latitude, longitude: place.longitude } });
    config.save(next);
    io.out(`weather = ${next.weather.place} (${next.weather.latitude}, ${next.weather.longitude})`);
    return 0;
  }
  if ((NESTED as readonly string[]).includes(k)) {
    const [section, field] = k.split(".") as ["user" | "speech", string];
    const raw = requireArg(args, 2, USAGE);
    const cfg = config.get();
    const next = ConfigSchema.parse({ ...cfg, [section]: { ...cfg[section], [field]: raw } });
    config.save(next);
    io.out(`${k} = ${JSON.stringify((next[section] as Record<string, unknown>)[field])}`);
    return 0;
  }
  if (!SETTABLE.includes(k as Settable)) throw new UsageError(USAGE);
  const v = coerce(requireArg(args, 2, USAGE));
  const next = ConfigSchema.parse({ ...config.get(), [k]: k === "publicUrl" && typeof v === "string" ? v.replace(/\/+$/, "") : v });
  config.save(next);
  io.out(`${k} = ${JSON.stringify(next[k as Settable])}`);
  return 0;
};
