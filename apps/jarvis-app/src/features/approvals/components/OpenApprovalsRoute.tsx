import { useEffect } from "react";
import { useLocation } from "wouter";
import { openApprovalsSheet } from "../sheetStore";

/**
 * `#/approvals` opens the approvals sheet over the home screen. Android notifications (apps/
 * jarvis-android) and launcher shortcuts link here; the route itself is replaced by home so Back
 * doesn't reopen it.
 */
export function OpenApprovalsRoute() {
  const [, navigate] = useLocation();
  useEffect(() => {
    openApprovalsSheet();
    navigate("/", { replace: true });
  }, [navigate]);
  return null;
}
