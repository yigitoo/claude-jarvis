import { useEffect } from "react";
import { useLocation } from "wouter";
import { createStore } from "../../shared/lib/createStore";
import { toggleSidebar } from "../../shared/lib/sidebar";
import { Sheet } from "../../shared/ui/Sheet";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl";

export const shortcutsOpen = createStore(false);
export const openShortcuts = () => shortcutsOpen.set(true);

/** Every key the app answers to, by where it works. Kept beside the code that binds them. */
export const SHORTCUTS: readonly { group: string; items: readonly { keys: string[]; label: string }[] }[] = [
  {
    group: "Anywhere",
    items: [
      { keys: [MOD, "K"], label: "Search chats, actions and pages" },
      { keys: [MOD, "Shift", "O"], label: "New chat" },
      { keys: [MOD, "\\"], label: "Show or hide the sidebar" },
      { keys: [MOD, "["], label: "Back" },
      { keys: [MOD, "]"], label: "Forward" },
      { keys: ["?"], label: "Show these shortcuts" },
    ],
  },
  {
    group: "Message field",
    items: [
      { keys: ["Enter"], label: "Send" },
      { keys: ["Shift", "Enter"], label: "New line" },
      { keys: ["/"], label: "Commands and skills" },
      { keys: ["Esc"], label: "Close the command menu" },
    ],
  },
  {
    group: "HUD",
    items: [
      { keys: ["F"], label: "Full screen" },
      { keys: ["Esc"], label: "Leave the HUD" },
    ],
  },
  {
    group: "Code",
    items: [
      { keys: [MOD, "P"], label: "Go to file" },
      { keys: [MOD, "S"], label: "Save" },
    ],
  },
];

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** "?" (outside a text field) opens the list. */
export function useShortcutsHotkey(): void {
  const [, navigate] = useLocation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = isMac ? e.metaKey : e.ctrlKey;
      // These work while typing too (as in Claude): they never insert text.
      if (mod && !e.altKey && e.key === "\\") {
        e.preventDefault();
        return toggleSidebar();
      }
      if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "o") {
        if (document.querySelector("dialog[open]")) return;
        e.preventDefault();
        return navigate("/");
      }
      if (e.key !== "?" || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      openShortcuts();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {keys.map((k) => (
        <kbd key={k} className="inline-flex h-6 min-w-6 items-center justify-center rounded-sm bg-surface-2 px-1.5 font-mono text-xs text-fg/90 ring-1 ring-line ring-inset">
          {k}
        </kbd>
      ))}
    </span>
  );
}

export function ShortcutsSheet() {
  const open = shortcutsOpen.use();
  return (
    <Sheet open={open} onClose={() => shortcutsOpen.set(false)} title="Keyboard shortcuts" wide>
      <div className="grid gap-x-10 gap-y-6 px-5 pb-6 sm:grid-cols-2">
        {SHORTCUTS.map((g) => (
          <section key={g.group} aria-label={g.group} className="flex flex-col gap-1">
            <h3 className="micro-label pb-1 text-subtle">{g.group}</h3>
            <ul className="flex flex-col">
              {g.items.map((s) => (
                <li key={s.label} className="flex min-h-9 items-center justify-between gap-4 border-b border-line/50 text-sm last:border-0">
                  <span className="min-w-0 text-muted">{s.label}</span>
                  <Keys keys={s.keys} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
