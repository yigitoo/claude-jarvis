import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Popover } from "./Popover";

function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const anchor = document.createElement("button");
  document.body.appendChild(anchor);
  return (
    <Popover anchor={anchor} open onClose={onClose} label="More places">
      <button role="menuitem">One</button>
      <button>Pin</button>
      <button role="menuitem" disabled>Off</button>
      <button role="menuitem">Two</button>
    </Popover>
  );
}

describe("Popover", () => {
  it("moves between menu items with the arrow keys, wrapping and skipping disabled ones", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const one = screen.getByRole("menuitem", { name: "One" });
    const two = screen.getByRole("menuitem", { name: "Two" });
    expect(document.activeElement).toBe(one);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(two);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(one);
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(two);
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(one);
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(two);
  });

  it("closes on Escape", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await userEvent.setup().keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
