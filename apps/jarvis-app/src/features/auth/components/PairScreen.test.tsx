import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PairScreen } from "./PairScreen";

vi.mock("../hooks/usePairing", () => ({
  usePairing: () => ({
    health: { isPending: true, isError: false, data: undefined },
    pair: { isPending: false, error: null, mutate: vi.fn() },
  }),
}));

function renderScreen(props: Partial<Parameters<typeof PairScreen>[0]> = {}) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <PairScreen initialCode="" alreadyPairedWith={null} onPaired={() => {}} {...props} />
    </QueryClientProvider>,
  );
}

type Bridge = NonNullable<Window["__JARVIS_DESKTOP__"]>;

describe("PairScreen back to desktop setup", () => {
  afterEach(() => {
    delete window.__JARVIS_DESKTOP__;
  });

  it("has no back button in a browser", () => {
    renderScreen();
    expect(screen.queryByRole("button", { name: "Back to setup" })).toBeNull();
  });

  it("returns to the desktop setup page from the main window", async () => {
    const showOnboarding = vi.fn(() => Promise.resolve());
    window.__JARVIS_DESKTOP__ = { window: "main", showOnboarding } as unknown as Bridge;
    renderScreen();
    await userEvent.click(screen.getByRole("button", { name: "Back to setup" }));
    expect(showOnboarding).toHaveBeenCalledOnce();
  });

  it("hides it in older desktop apps without the command", () => {
    window.__JARVIS_DESKTOP__ = { window: "main" } as unknown as Bridge;
    renderScreen();
    expect(screen.queryByRole("button", { name: "Back to setup" })).toBeNull();
  });
});
