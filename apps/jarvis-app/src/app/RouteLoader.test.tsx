import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { lazy, Suspense } from "react";
import { RouteLoader } from "./RouteLoader";

const Never = lazy(() => new Promise<never>(() => undefined));

describe("RouteLoader", () => {
  afterEach(() => vi.useRealTimers());

  it("shows nothing at first, so a fast load does not flash", () => {
    vi.useFakeTimers();
    render(<Suspense fallback={<RouteLoader />}><Never /></Suspense>);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows a Loading status while a screen's code is still on its way", () => {
    vi.useFakeTimers();
    render(<Suspense fallback={<RouteLoader />}><Never /></Suspense>);
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });
});
