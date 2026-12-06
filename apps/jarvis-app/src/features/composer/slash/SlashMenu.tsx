import { useEffect, useRef } from "react";
import { Blocks, FileText } from "lucide-react";
import type { AgentId } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { BrandMark, hasBrandMark } from "../../../shared/brand/BrandMark";
import type { SlashItem } from "./slashItems";

export const slashOptionId = (listId: string, i: number) => `${listId}-opt-${i}`;

/**
 * The list under "/": Jarvis's commands first, then the active agent's skills. Keyboard stays in
 * the textarea (aria-activedescendant); the mouse picks too. Purpose: a command, not navigation.
 */
export function SlashMenu({
  id,
  items,
  active,
  agent,
  agentName,
  loading,
  onPick,
  onHover,
}: {
  id: string;
  items: SlashItem[];
  active: number;
  agent: AgentId | null;
  agentName: string | null;
  loading: boolean;
  onPick: (item: SlashItem) => void;
  onHover: (i: number) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(slashOptionId(id, active))}`)?.scrollIntoView({ block: "nearest" });
  }, [id, active]);

  const firstAgent = items.findIndex((i) => i.type === "agent");
  return (
    <div className="absolute inset-x-0 bottom-full z-30 mb-2 overflow-hidden rounded-xl bg-surface shadow-float">
      <ul ref={listRef} id={id} role="listbox" aria-label="Commands and skills" className="max-h-80 overflow-y-auto overscroll-contain p-1.5">
        {items.map((item, i) => {
          const header = i === 0 && item.type === "jarvis" ? "Jarvis" : i === firstAgent ? `${agentName ?? "Agent"} skills` : null;
          const on = i === active;
          return (
            <li key={`${item.type}:${item.name}`} role="presentation">
              {header ? <p className="micro-label px-2.5 pt-2 pb-1 text-subtle">{header}</p> : null}
              <div
                id={slashOptionId(id, i)}
                role="option"
                aria-selected={on}
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => (on ? undefined : onHover(i))}
                onClick={() => onPick(item)}
                className={cx("flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5", on ? "bg-surface-2" : "")}
              >
                <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-2 text-muted ring-1 ring-line">
                  {item.type === "jarvis" ? (
                    <item.icon className="size-3.5" strokeWidth={1.75} />
                  ) : item.kind === "command" ? (
                    <FileText className="size-3.5" strokeWidth={1.75} />
                  ) : agent && hasBrandMark(agent) ? (
                    <BrandMark brand={agent} className="size-3.5" />
                  ) : (
                    <Blocks className="size-3.5" strokeWidth={1.75} />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 items-baseline gap-2.5">
                  <span className="shrink-0 font-mono text-[13px] text-fg">/{item.name}</span>
                  <span className="truncate text-xs text-muted">{item.description}</span>
                </span>
                {item.type === "agent" && item.source === "project" ? <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] text-muted ring-1 ring-line">project</span> : null}
              </div>
            </li>
          );
        })}
        {loading ? <li className="px-2.5 py-2 text-xs text-muted">Loading {agentName ?? "agent"} skills…</li> : null}
      </ul>
    </div>
  );
}
