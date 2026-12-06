import { describe, expect, it } from "vitest";
import { Endpointer } from "./endpoint";

const run = (e: Endpointer, frames: Array<[db: number, ms: number]>, from = 0, tick = 50) => {
  let t = from;
  let last = "listening";
  for (const [db, ms] of frames) {
    for (let end = t + ms; t < end; t += tick) {
      last = e.step(db, t);
      if (last === "end") return { last, t };
    }
  }
  return { last, t };
};

describe("Endpointer", () => {
  it("ends a turn after speech and a short silence", () => {
    const e = new Endpointer();
    const r = run(e, [[-70, 500], [-30, 1500], [-70, 3000]]);
    expect(r.last).toBe("end");
    expect(r.t).toBeGreaterThanOrEqual(1950 + 1100);
    expect(r.t).toBeLessThan(2000 + 1300);
  });

  it("keeps listening through a pause shorter than the silence window", () => {
    const e = new Endpointer();
    const r = run(e, [[-70, 300], [-30, 800], [-70, 700], [-30, 800]]);
    expect(r.last).toBe("listening");
  });

  it("ignores a click that never becomes speech, then gives up", () => {
    const e = new Endpointer();
    const r = run(e, [[-70, 500], [-25, 100], [-70, 9000]]);
    expect(e.heardSpeech).toBe(false);
    expect(r.last).toBe("end");
    expect(r.t).toBeGreaterThanOrEqual(8000);
  });
});
