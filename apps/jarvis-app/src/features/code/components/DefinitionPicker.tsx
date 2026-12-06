import { useEffect, useId, useState } from "react";
import { useModalDialog } from "../../../shared/hooks/useModalDialog";
import { cx } from "../../../shared/lib/cx";
import type { Target } from "../definition";
import { FileIcon } from "../fileIcons";

/** Several declarations matched a Cmd+click: pick one, as VS Code's peek list does. */
export function DefinitionPicker({ name, targets, onClose, onPick }: { name: string; targets: Target[] | null; onClose: () => void; onPick: (t: Target) => void }) {
  const open = targets !== null;
  const { ref, onCancel } = useModalDialog(open, onClose);
  const [sel, setSel] = useState(0);
  const listId = useId();
  useEffect(() => setSel(0), [targets]);
  useEffect(() => {
    document.getElementById(`${listId}-${sel}`)?.scrollIntoView({ block: "nearest" });
  }, [sel, listId]);
  const list = targets ?? [];
  const pick = (t: Target | undefined) => {
    if (!t) return;
    onPick(t);
    onClose();
  };

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-label={`Definitions of ${name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSel((s) => Math.min(s + 1, list.length - 1));
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setSel((s) => Math.max(s - 1, 0));
        } else if (e.key === "Enter") {
          e.preventDefault();
          pick(list[sel]);
        }
      }}
      className="m-0 mx-auto mt-[12vh] w-[min(40rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl bg-surface p-0 text-fg shadow-[var(--elevation-float)] backdrop:bg-[var(--scrim)]"
    >
      <p className="border-b border-line px-4 py-2.5 text-sm text-muted">
        {list.length} definitions of <code className="font-mono text-fg">{name}</code>
      </p>
      <ul id={listId} role="listbox" aria-label="Definitions" tabIndex={0} autoFocus aria-activedescendant={list.length ? `${listId}-${sel}` : undefined} className="max-h-[50vh] overflow-y-auto p-1.5 outline-none">
        {list.map((t, i) => (
          <li
            key={`${t.path}:${t.line}`}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === sel}
            onMouseEnter={() => setSel(i)}
            onClick={() => pick(t)}
            className={cx("flex cursor-pointer flex-col gap-0.5 rounded-md px-2.5 py-1.5", i === sel && "bg-surface-2")}
          >
            <span className="flex min-w-0 items-center gap-2 text-sm">
              <FileIcon name={t.path.slice(t.path.lastIndexOf("/") + 1)} className="size-4 shrink-0" />
              <span className="truncate">{t.path.slice(t.path.lastIndexOf("/") + 1)}</span>
              <span className="truncate font-mono text-xs text-subtle">
                {t.path.includes("/") ? t.path.slice(0, t.path.lastIndexOf("/")) : ""}:{t.line}
              </span>
            </span>
            {t.preview ? <code className="truncate pl-6 font-mono text-xs text-muted">{t.preview}</code> : null}
          </li>
        ))}
      </ul>
    </dialog>
  );
}
