import { describe, expect, it, vi } from "vitest";
import type { Workspace } from "@superskill/protocol";
import { HOME_DRAFT_KEY } from "../home/components/HomeComposer";
import { getSettings } from "../settings/store";
import { askJarvis } from "./hooks";

describe("askJarvis", () => {
  it("drafts the prompt on Home in that project", () => {
    const navigate = vi.fn();
    askJarvis({ id: "ws_1" } as Workspace, "Fix #4", navigate);
    expect(sessionStorage.getItem(HOME_DRAFT_KEY)).toBe("Fix #4");
    expect(getSettings().workspaceId).toBe("ws_1");
    expect(navigate).toHaveBeenCalledWith("/");
  });
});
