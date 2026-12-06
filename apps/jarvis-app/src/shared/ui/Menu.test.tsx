import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Trash2, Pencil } from "lucide-react";
import { Menu } from "./Menu";

describe("Menu", () => {
  it("runs an item's letter shortcut even when focus is not inside the menu (WebKit doesn't focus a clicked button)", () => {
    const del = vi.fn();
    const rename = vi.fn();
    render(<Menu label="More" trigger="…" placement="down" items={[{ label: "Rename", icon: Pencil, onSelect: rename }, { label: "Delete", icon: Trash2, onSelect: del, tone: "danger" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    // Focus somewhere else entirely, as after a click in Safari / the desktop app.
    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.keyDown(document.body, { key: "d" });
    expect(del).toHaveBeenCalledOnce();
    expect(rename).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("ignores letters once closed", () => {
    const del = vi.fn();
    render(<Menu label="More" trigger="…" items={[{ label: "Delete", icon: Trash2, onSelect: del }]} />);
    fireEvent.keyDown(document.body, { key: "d" });
    expect(del).not.toHaveBeenCalled();
  });
});
