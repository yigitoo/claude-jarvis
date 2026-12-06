import { describe, expect, it } from "vitest";
import { decideSync } from "./sync";

const at = "2026-12-06T20:00:00.000Z";
const later = "2026-12-06T21:00:00.000Z";

describe("decideSync", () => {
  it("a new device (or new address) takes the hub's settings instead of overwriting them", () => {
    expect(decideSync({ serverAt: at, state: { at: null, dirty: true }, hasLocal: true })).toBe("apply");
  });
  it("the first device with settings fills an empty hub; a blank one leaves it alone", () => {
    expect(decideSync({ serverAt: null, state: { at: null, dirty: false }, hasLocal: true })).toBe("push");
    expect(decideSync({ serverAt: null, state: { at: null, dirty: false }, hasLocal: false })).toBe("none");
  });
  it("applies a change from another device, sends ours when we have unsent edits", () => {
    expect(decideSync({ serverAt: later, state: { at, dirty: false }, hasLocal: true })).toBe("apply");
    expect(decideSync({ serverAt: later, state: { at, dirty: true }, hasLocal: true })).toBe("push");
    expect(decideSync({ serverAt: at, state: { at, dirty: true }, hasLocal: true })).toBe("push");
    expect(decideSync({ serverAt: at, state: { at, dirty: false }, hasLocal: true })).toBe("none");
  });
});
