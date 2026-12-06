import { render, renderHook, waitFor } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { describe, expect, it } from "vitest";
import { useApprovalsSheet } from "../sheetStore";
import { OpenApprovalsRoute } from "./OpenApprovalsRoute";

describe("OpenApprovalsRoute", () => {
  it("opens the approvals sheet and replaces the route with home", async () => {
    const loc = memoryLocation({ path: "/approvals", record: true });
    const sheet = renderHook(() => useApprovalsSheet());
    expect(sheet.result.current.isOpen).toBe(false);
    render(
      <Router hook={loc.hook}>
        <OpenApprovalsRoute />
      </Router>,
    );
    await waitFor(() => expect(sheet.result.current.isOpen).toBe(true));
    expect(loc.history).toEqual(["/"]);
    sheet.result.current.close();
  });
});
