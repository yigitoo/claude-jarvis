import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { UsageFooter } from "./UsageFooter";

describe("UsageFooter", () => {
  it("calls the cost an estimate on a plan, and shows what is left of its limits", () => {
    render(<UsageFooter usage={{ costUsd: 0.42, plan: { subscription: "max", fiveHour: { percent: 23.4, resetsAt: null }, sevenDay: { percent: 41, resetsAt: null } } }} />);
    expect(screen.getByText("77% left")).toBeInTheDocument();
    expect(screen.getByText("59% left")).toBeInTheDocument();
    expect(screen.getByText("Est. cost").parentElement).toHaveAttribute("title", expect.stringMatching(/Not billed on your Claude plan/));
  });

  it("shows the cost with an API key", () => {
    render(<UsageFooter usage={{ costUsd: 0.42 }} />);
    expect(screen.getByText("Cost")).toBeInTheDocument();
  });
});
