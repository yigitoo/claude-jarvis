import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { fileDialog, openFileDialog } from "../fileDialog";
import { FileDialogHost } from "./FileDialog";

// The editor chunk failing to download (a flaky connection, an update mid-session).
vi.mock("./FileDialogBody", () => {
  throw new Error("Failed to fetch dynamically imported module: /assets/FileDialogBody-x.js");
});

describe("FileDialogHost", () => {
  it("keeps the app up and closes the popup when the editor code cannot load", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <>
        <FileDialogHost />
        <p>rest of the app</p>
      </>,
    );
    act(() => openFileDialog("w1", "src/app.ts"));
    await waitFor(() => expect(fileDialog.get()).toBeNull());
    expect(screen.getByText("rest of the app")).toBeInTheDocument();
    spy.mockRestore();
  });
});
