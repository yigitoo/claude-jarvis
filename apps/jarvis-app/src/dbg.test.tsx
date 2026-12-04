import { it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
const fn = vi.fn(async () => { throw new Error("boom"); });
function C() {
  const m = useMutation({ mutationFn: fn });
  return <button onClick={() => m.mutate()}>{m.isError ? "err" : "go"}</button>;
}
it("react mutation", async () => {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}><C /></QueryClientProvider>);
  await userEvent.click(screen.getByRole("button"));
  await screen.findByText("err");
});
