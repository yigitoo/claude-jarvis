import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Workspace } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { Starters } from "./Starters";

vi.mock("../../../shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../shared/api")>();
  return { ...actual, api: { ...actual.api, workspaces: vi.fn() } };
});

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Starters />
    </QueryClientProvider>,
  );
}

describe("Starters", () => {
  beforeEach(() => vi.mocked(api.workspaces).mockReset());

  it("is hidden when there is no project for its prompts to run in", async () => {
    vi.mocked(api.workspaces).mockResolvedValue([]);
    renderIt();
    await vi.waitFor(() => expect(api.workspaces).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText("Start with")).toBeNull();
  });

  it("shows the starters once there is a project", async () => {
    vi.mocked(api.workspaces).mockResolvedValue([{ id: "w1", name: "api" } as Workspace]);
    renderIt();
    expect(await screen.findByText("Start with")).toBeInTheDocument();
  });
});
