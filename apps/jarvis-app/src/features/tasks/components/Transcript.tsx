import { useEffect, useMemo, useRef } from "react";
import type { JarvisEvent } from "@superskill/protocol";
import { looksLikePath, openFileDialog } from "../../code/fileDialog";
import { Markdown } from "../../../shared/ui/Markdown";
import { buildLog, groupLog, type DisplayBlock } from "../taskLog";
import { ToolGroup } from "./ToolGroup";
import { ResolvedApprovalLine } from "./ResolvedApprovalLine";
import { ArtifactLogLine } from "../../artifacts/components/ArtifactLogLine";

function Block({ block, streaming }: { block: DisplayBlock; streaming: boolean }) {
  switch (block.kind) {
    case "text":
      return <Markdown source={block.text} className={streaming ? "jv-caret-last" : undefined} />;
    case "tools":
      return <ToolGroup items={block.items} />;
    case "approval":
      return block.approval.status === "pending" ? null : <ResolvedApprovalLine approval={block.approval} />;
    case "artifact":
      return <ArtifactLogLine artifact={block.artifact} />;
  }
}

/** The assistant's stream: prose, tool timeline, decisions, artifacts - in order. */
export function Transcript({ events, running, workspaceId }: { events: JarvisEvent[]; running: boolean; workspaceId?: string }) {
  const blocks = useMemo(() => groupLog(buildLog(events)), [events]);
  const lastText = blocks.findLastIndex((b) => b.kind === "text");
  const box = useRef<HTMLDivElement>(null);
  // A path the agent wrote as code ("src/app.ts") opens the file over the chat.
  useEffect(() => {
    if (!workspaceId) return;
    for (const code of box.current?.querySelectorAll<HTMLElement>(".prose-jv code:not(pre code):not([data-path])") ?? []) {
      if (!looksLikePath(code.textContent ?? "")) continue;
      code.dataset.path = code.textContent!.trim();
      code.setAttribute("role", "link");
      code.tabIndex = 0;
      code.title = "Open this file";
    }
  });
  const openAt = (el: EventTarget | null) => {
    const code = el instanceof Element ? el.closest<HTMLElement>("code[data-path]") : null;
    if (!code || !workspaceId) return false;
    openFileDialog(workspaceId, code.dataset.path!);
    return true;
  };
  return (
    <div
      ref={box}
      aria-live="polite"
      aria-relevant="additions text"
      onClick={(e) => openAt(e.target)}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && openAt(e.target)) e.preventDefault();
      }}
      className="flex flex-col gap-5"
    >
      {blocks.map((b, i) => (
        <Block key={b.key} block={b} streaming={running && i === lastText && i === blocks.length - 1} />
      ))}
    </div>
  );
}
