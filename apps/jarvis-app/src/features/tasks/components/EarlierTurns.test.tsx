import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { EarlierTurns } from "./EarlierTurns";

vi.mock("../../../shared/api", async (importOriginal) => {
  const mod = await importOriginal<typeof import("../../../shared/api")>();
  return { ...mod, api: { ...mod.api, getTask: vi.fn() } };
});

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <EarlierTurns id="t_1" />
    </QueryClientProvider>,
  );

describe("EarlierTurns", () => {
  it("shows that earlier messages are loading instead of leaving a silent gap", () => {
    vi.mocked(api.getTask).mockReturnValue(new Promise(() => {}));
    mount();
    expect(screen.getByLabelText("Loading earlier messages")).toBeInTheDocument();
  });

  it("says when the earlier part can't be loaded and offers to try again", async () => {
    vi.mocked(api.getTask).mockRejectedValue(new Error("offline"));
    mount();
    expect(await screen.findByText(/Couldn't load the earlier part of this chat/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
