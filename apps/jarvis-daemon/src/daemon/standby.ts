import { HealthSchema } from "@superskill/protocol";

const HEALTH_TIMEOUT_MS = 1000;
/** With 5 s retries: check about once a minute. */
const DEFAULT_RECHECK_EVERY = 12;

/** Does a Jarvis daemon answer on this loopback port? Anything else (or nothing) is "no". */
export async function isJarvisAt(port: number, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchImpl(`http://127.0.0.1:${port}/v1/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    if (!res.ok) return false;
    return HealthSchema.safeParse(await res.json()).success;
  } catch {
    return false;
  }
}

export interface ClaimOptions {
  isOtherJarvis: () => Promise<boolean>;
  log: (line: string) => void;
  retryMs: number;
  /** Ask again every this many retries whether it is still a Jarvis holding the port. */
  recheckEvery?: number;
  sleep?: (ms: number) => Promise<void>;
}

const isAddrInUse = (err: unknown): boolean => (err as NodeJS.ErrnoException | null)?.code === "EADDRINUSE";

/**
 * Bind the port, or stand by while another Jarvis holds it. Exiting instead made launchd restart
 * the daemon every 10 s for hours (one log line each time); waiting means this one takes over as
 * soon as the other stops. A port held by something that is not Jarvis still fails at once.
 */
export async function claimPort<T>(tryListen: () => Promise<T>, o: ClaimOptions): Promise<T> {
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const recheckEvery = o.recheckEvery ?? DEFAULT_RECHECK_EVERY;
  let announced = false;
  for (let attempt = 0; ; attempt++) {
    try {
      return await tryListen();
    } catch (err) {
      if (!isAddrInUse(err)) throw err;
      // First time, then now and then: if the Jarvis we waited for was replaced by something
      // else, fail like before instead of waiting forever in silence.
      if (!announced || attempt % recheckEvery === 0) {
        if (!(await o.isOtherJarvis())) throw err;
      }
      if (!announced) {
        o.log("Another Jarvis is already running on this port. Waiting to take over when it stops.");
        announced = true;
      }
      await sleep(o.retryMs);
    }
  }
}
