import { getSettings } from "../settings/store";
import { vibrate } from "../../shared/lib/haptics";
import type { EventHandler } from "../live/types";

const HIGH_RISK_PATTERN = [60, 80, 60];
const NORMAL_PATTERN = 20;

/** A short buzz for new approvals; a distinct pattern for high risk. */
export const approvalHapticsHandler: EventHandler = (e) => {
  if (e.type !== "approval.requested" || e.approval.status !== "pending" || !getSettings().haptics) return;
  vibrate(e.approval.risk === "high" ? HIGH_RISK_PATTERN : NORMAL_PATTERN);
};
