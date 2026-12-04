/** Renders the onboarding state: which step is shown and what the status row says. */
import { byId, show } from "./dom";
import type { DaemonStatus } from "./ipc";

export type Stage = "checking" | "offline" | "pair";

const PLACE: Record<string, string> = { macos: "this Mac", windows: "this PC" };
const DEFAULT_PLACE = "this computer";

export function placeName(platform: string): string {
  return PLACE[platform] ?? DEFAULT_PLACE;
}

interface Copy {
  title: string;
  lead: string;
}

function copyFor(stage: Stage, place: string, status: DaemonStatus | null): Copy {
  switch (stage) {
    case "checking":
      return { title: "Connecting to Jarvis", lead: `Looking for the Jarvis service on ${place}.` };
    case "offline":
      return {
        title: `Start Jarvis on ${place}`,
        lead: "Jarvis runs as a small service next to your code and your coding agent. This app is its window; the service is not answering yet.",
      };
    case "pair":
      return {
        title: `Pair ${place}`,
        lead: `The service is running${status?.computerName ? ` on ${status.computerName}` : ""}. Pair once and this app signs in like your phone does, with its own revocable device token.`,
      };
  }
}

export function stageFor(status: DaemonStatus | null): Stage {
  if (!status) return "checking";
  return status.reachable ? "pair" : "offline";
}

function statusText(status: DaemonStatus | null): { state: string; text: string } {
  if (!status) return { state: "checking", text: "Checking" };
  if (status.reachable) {
    const version = status.version ? ` - v${status.version}` : "";
    return { state: "ok", text: `Running${version}` };
  }
  const detail = status.detail ?? "not reachable";
  return { state: "offline", text: detail.charAt(0).toUpperCase() + detail.slice(1) };
}

export function render(stage: Stage, status: DaemonStatus | null, platform: string): void {
  const copy = copyFor(stage, placeName(platform), status);
  byId("title").textContent = copy.title;
  byId("lead").textContent = copy.lead;

  const { state, text } = statusText(status);
  byId("status").dataset.state = state;
  byId("status-text").textContent = text;
  if (status) byId("address").textContent = status.url;

  show(byId("state-offline"), stage === "offline");
  show(byId("state-pair"), stage === "pair");
}
