import type { Approval } from "@superskill/protocol";

export type Risk = Approval["risk"];

export interface Classification {
  risk: Risk;
  /** Why the guard flagged it (shown on the phone). */
  reason?: string;
  /** One human line, e.g. "Run: npm test". Already redacted. */
  summary: string;
  /** Medium calls that may be auto-approved when config.autoApproveMedium is on. */
  autoApprovable: boolean;
  /** Key used by "remember" (same tool + pattern for the rest of the task). */
  rememberKey: string;
  /**
   * Can't be undone or reaches past this computer's files (root, disks, running downloaded
   * code, secrets, mail under your name): asked even in Full Access mode.
   */
  critical?: boolean;
}

export type ToolInput = Record<string, unknown>;
