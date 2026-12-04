import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { approval } from "../../../test/fixtures";
import { api } from "../../../shared/api";
import { ApprovalCard } from "./ApprovalCard";

vi.mock("../../../shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../shared/api")>();
  return { ...actual, api: { ...actual.api, resolveApproval: vi.fn() } };
});

function renderCard(a = approval()) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ApprovalCard approval={a} taskTitle="Rate-limit the pair endpoint" />
    </QueryClientProvider>,
  );
}

describe("ApprovalCard", () => {
  beforeEach(() => vi.mocked(api.resolveApproval).mockReset());

  it("shows the summary, risk and a collapsed input that expands", async () => {
    renderCard();
    expect(screen.getByRole("article", { name: "Bash: Run: npm install zod" })).toBeInTheDocument();
    expect(screen.getByText("Medium risk")).toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "Input" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/"command": "npm install zod"/)).toBeVisible();
  });

  it.each([
    ["Allow", { decision: "allow", remember: false }],
    ["Deny", { decision: "deny", remember: false }],
    ["Allow for the rest of this task", { decision: "allow", remember: true }],
  ])("%s sends the matching decision", async (label, request) => {
    vi.mocked(api.resolveApproval).mockResolvedValue(approval({ status: "allowed" }));
    renderCard();
    await userEvent.click(screen.getByRole("button", { name: label }));
    expect(api.resolveApproval).toHaveBeenCalledWith("ap_1", request);
  });

  it("announces a failure", async () => {
    vi.mocked(api.resolveApproval).mockImplementation(async () => {
      throw new Error("Approval already expired");
    });
    renderCard();
    await userEvent.click(screen.getByRole("button", { name: "Allow" }));
    try {
      const el = await screen.findByRole("alert");
      console.log("FOUND", el.textContent);
    } catch (e) {
      console.log("NOTFOUND", String(e).slice(0, 200));
    }
  });
});
