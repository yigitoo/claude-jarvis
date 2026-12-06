import { describe, expect, it } from "vitest";
import { closeTopmost } from "./backGesture";

describe("closeTopmost", () => {
  it("sends Escape to an open menu and reports it handled", () => {
    document.body.innerHTML = `<div role="menu"><button>Pin</button></div>`;
    const keys: string[] = [];
    document.querySelector("[role=menu]")!.addEventListener("keydown", (e) => keys.push((e as KeyboardEvent).key));
    expect(closeTopmost()).toBe(true);
    expect(keys).toEqual(["Escape"]);
  });

  it("reports nothing open so the shell goes back a page", () => {
    document.body.innerHTML = `<main></main>`;
    expect(closeTopmost()).toBe(false);
  });
});
