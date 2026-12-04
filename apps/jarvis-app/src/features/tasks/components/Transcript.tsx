import { useMemo } from "react";
import type { JarvisEvent } from "@superskill/protocol";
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
export function Transcript({ events, running }: { events: JarvisEvent[]; running: boolean }) {
  const blocks = useMemo(() => groupLog(buildLog(events)), [events]);
  const lastText = blocks.findLastIndex((b) => b.kind === "text");
  return (
    <div aria-live="polite" aria-relevant="additions text" className="flex flex-col gap-5">
      {blocks.map((b, i) => (
        <Block key={b.key} block={b} streaming={running && i === lastText && i === blocks.length - 1} />
      ))}
    </div>
  );
}
