import { it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApprovalCard } from "./features/approvals/components/ApprovalCard";
import { approval } from "./test/fixtures";
import { api } from "./shared/api";
vi.mock("./shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./shared/api")>();
  return { ...actual, api: { ...actual.api, resolveApproval: vi.fn() } };
});
function C() {
  const m = useResolveApproval("ap_1");
  return <button onClick={() => m.mutate("allow")}>{m.isError ? "err" : "go"}</button>;
}
it("react mutation", async () => {
  vi.mocked(api.resolveApproval).mockRejectedValue(new Error("boom"));
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}><ApprovalCard approval={approval()} /></QueryClientProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Allow" }));
  await screen.findByRole("alert");
});
