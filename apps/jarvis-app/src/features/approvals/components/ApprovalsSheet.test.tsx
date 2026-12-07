import { act } from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { openApprovalsSheet } from "../sheetStore";
import { ApprovalsSheet } from "./ApprovalsSheet";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});

describe("ApprovalsSheet, nothing waiting", () => {
  it("explains what approvals are and that unanswered ones are denied", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ApprovalsSheet />
      </QueryClientProvider>,
    );
    act(() => openApprovalsSheet());
    expect(screen.getByText("Nothing waiting")).toBeInTheDocument();
    expect(screen.getByText(/asks here first/)).toBeInTheDocument();
    expect(screen.getByText(/Risky steps wait for your answer, and a request nobody answers is denied when its timer runs out\./)).toBeInTheDocument();
  });
});
