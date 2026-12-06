import type { Weather } from "@superskill/protocol";

/** The default place (config.json `weather` overrides it). */
export const WEATHER_PLACE = { name: "Istanbul", latitude: 41.01, longitude: 28.98 } as const;
export interface WeatherPlace {
  name: string;
  latitude: number;
  longitude: number;
}
const TTL_MS = 10 * 60_000;
const TIMEOUT_MS = 8_000;

/** WMO weather interpretation codes, as Open-Meteo documents them. */
export function weatherSummary(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Showers";
  if (code === 85 || code === 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Unknown";
}

/** Current weather from Open-Meteo (no key, no personal data sent), cached for ten minutes. */
export function createWeather(fetchImpl: typeof fetch = fetch, now: () => number = Date.now, place: () => WeatherPlace = () => WEATHER_PLACE) {
  let cached: { at: number; key: string; value: Weather } | null = null;
  // Two requests while the cache is cold share one fetch.
  let inflight: Promise<Weather> | null = null;
  return {
    read(): Promise<Weather> {
      const p = place();
      const key = `${p.latitude},${p.longitude}`;
      if (cached && cached.key === key && now() - cached.at < TTL_MS) return Promise.resolve(cached.value);
      inflight ??= fetchWeather(p, key).finally(() => (inflight = null));
      return inflight;
    },
  };

  async function fetchWeather(p: WeatherPlace, key: string): Promise<Weather> {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code,is_day&timezone=auto`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`Open-Meteo answered HTTP ${res.status}`);
      const body = (await res.json()) as { current?: { temperature_2m?: number; weather_code?: number; is_day?: number; time?: string } };
      const c = body.current;
      if (!c || typeof c.temperature_2m !== "number" || typeof c.weather_code !== "number") throw new Error("Open-Meteo sent no current weather");
      const value: Weather = { place: p.name, temperatureC: c.temperature_2m, code: c.weather_code, summary: weatherSummary(c.weather_code), isDay: c.is_day === 1, at: new Date(now()).toISOString() };
      cached = { at: now(), key, value };
      return value;
  }
}
