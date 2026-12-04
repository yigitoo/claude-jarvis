import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { normalizeCode, PairForm } from "./PairForm";

describe("pairing code input", () => {
  it("keeps letters and digits, uppercased, at most 8", () => {
    expect(normalizeCode(" abcd-2345 ")).toBe("ABCD2345");
    expect(normalizeCode("ABCD - 2345 XYZ")).toBe("ABCD2345");
  });

  it("cannot take more than 8 characters and submits only a full code", async () => {
    const onSubmit = vi.fn();
    render(<PairForm initialCode="" pending={false} error={null} onSubmit={onSubmit} />);
    const input = screen.getByLabelText("Pairing code");
    const pair = screen.getByRole("button", { name: "Pair" });
    await userEvent.type(input, "abcd234");
    expect(pair).toBeDisabled();
    await userEvent.type(input, "5678");
    expect(input).toHaveValue("ABCD-2345");
    await userEvent.click(pair);
    expect(onSubmit).toHaveBeenCalledWith("ABCD2345", expect.any(String));
  });
});
