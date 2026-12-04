import { cx } from "../../../shared/lib/cx";
import { useHealth } from "../../computer/hooks/useComputer";
import { useStreamStatus } from "../../live/StreamStatusContext";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";
import { Skeleton } from "../../../shared/ui/Skeleton";

const streamText = { idle: "Not connected", connecting: "Connecting", live: "Live", reconnecting: "Reconnecting", unauthorized: "Signed out" } as const;

export function ComputerSection() {
  const health = useHealth();
  const status = useStreamStatus();
  const h = health.data;
  return (
    <SettingsGroup title="Computer">
      {!h ? (
        <div className="py-3">{health.isError ? <p className="text-sm text-danger-text">{health.error.message}</p> : <Skeleton className="h-16" />}</div>
      ) : (
        <>
          <SettingsRow label="Name">{h.name}</SettingsRow>
          <SettingsRow label="Connection">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cx("size-1.5 rounded-full", status === "live" ? "bg-muted" : "bg-signal")} />
              {streamText[status]}
            </span>
          </SettingsRow>
          <SettingsRow label="Jarvis">
            <span className="font-mono tabular-nums">v{h.version}</span> <span className="text-muted">· protocol {h.protocol}</span>
          </SettingsRow>
          {(h.agents ?? []).map((a) => (
            <SettingsRow key={a.id} label={a.name}>
              <span className={a.available ? "" : "text-muted"}>
                {a.available ? (a.isDefault ? "Default" : "Available") : (a.detail ?? "Not available")}
                {a.available && !a.supportsApprovals ? <span className="text-muted"> · no approvals</span> : null}
              </span>
            </SettingsRow>
          ))}
          {h.brain ? <SettingsRow label="Brain">{h.brain.enabled ? <span className="tabular-nums">{h.brain.pages} pages</span> : "Off"}</SettingsRow> : null}
        </>
      )}
    </SettingsGroup>
  );
}
