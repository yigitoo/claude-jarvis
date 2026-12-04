/**
 * Copyable commands: a click anywhere on the block copies it (the button is the keyboard and
 * screen-reader path). Clipboard API, a visible "Copied" state, and a polite announcement.
 * Selecting text by dragging still works: a click that ends a selection does not copy.
 */
export type CopyLabels = { done: string; failed: string; announce: string; failedAnnounce: string };

export function initCopyButtons(labels: CopyLabels): void {
  const live = document.querySelector<HTMLElement>("[data-live]");
  for (const root of document.querySelectorAll<HTMLElement>("[data-copy-root]")) {
    if (root.dataset.copyReady) continue;
    root.dataset.copyReady = "";
    const button = root.querySelector<HTMLButtonElement>("[data-copy]");
    const node = root.querySelector<HTMLElement>("[data-copy-text]");
    if (!button || !node) continue;
    const original = button.textContent ?? "";
    let timer = 0;
    const copy = async () => {
      let ok = true;
      try {
        await navigator.clipboard.writeText(node.textContent ?? "");
      } catch {
        ok = false;
        const range = document.createRange();
        range.selectNodeContents(node);
        const sel = getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
      button.textContent = ok ? labels.done : labels.failed;
      button.dataset.state = ok ? "done" : "failed";
      root.dataset.state = ok ? "done" : "failed";
      if (live) live.textContent = ok ? labels.announce : labels.failedAnnounce;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.textContent = original;
        delete button.dataset.state;
        delete root.dataset.state;
        if (live) live.textContent = "";
      }, 1800);
    };
    root.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-copy]")) return void copy();
      if (getSelection()?.toString()) return; // the user is selecting part of it
      void copy();
    });
  }
}
