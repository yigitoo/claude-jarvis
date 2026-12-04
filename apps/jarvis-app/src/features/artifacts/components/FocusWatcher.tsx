import { useEffect } from "react";
import { useLocation } from "wouter";
import { focusRequest, openArtifact } from "../uiStore";

/** Agent asked to show something now (placement "focus"): open it and bring its task forward. */
export function FocusWatcher() {
  const request = focusRequest.use();
  const [location, navigate] = useLocation();
  useEffect(() => {
    if (!request) return;
    focusRequest.set(null);
    openArtifact(request.id);
    const target = request.taskId ? `/t/${request.taskId}` : "/artifacts";
    if (location !== target && !location.startsWith("/artifacts")) navigate(target);
  }, [request, location, navigate]);
  return null;
}
