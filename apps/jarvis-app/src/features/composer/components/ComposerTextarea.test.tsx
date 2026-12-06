import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ComposerTextarea } from "./ComposerTextarea";

const base = { ref: null, id: "t", label: "Message", value: "", onChange: () => {}, onKeyDown: () => {}, placeholder: "", describedBy: "h" };

describe("ComposerTextarea paste", () => {
  it("hands pasted images to onFiles", () => {
    const onFiles = vi.fn();
    render(<ComposerTextarea {...base} onFiles={onFiles} />);
    const file = new File(["x"], "image.png", { type: "image/png" });
    fireEvent.paste(screen.getByLabelText("Message"), { clipboardData: { files: [file], items: [] } });
    expect(onFiles).toHaveBeenCalledWith([file]);
  });

  it("leaves a text paste alone", () => {
    const onFiles = vi.fn();
    render(<ComposerTextarea {...base} onFiles={onFiles} />);
    fireEvent.paste(screen.getByLabelText("Message"), { clipboardData: { files: [], items: [] } });
    expect(onFiles).not.toHaveBeenCalled();
  });
});
