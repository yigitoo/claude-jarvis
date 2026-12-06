import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AttachMenu } from "./AttachMenu";

describe("AttachMenu", () => {
  it("opens its menu from the + and runs a command", () => {
    const onCommand = vi.fn();
    render(<AttachMenu photo={false} onCommand={onCommand} />);
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Commands and actions/ }));
    expect(onCommand).toHaveBeenCalledOnce();
  });

  it("draws nothing with no items", () => {
    const { container } = render(<AttachMenu photo={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
