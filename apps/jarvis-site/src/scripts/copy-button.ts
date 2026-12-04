/** Copy buttons: Clipboard API, a visible "Copied" state, and a polite announcement. */
export type CopyLabels = { done: string; failed: string; announce: string; failedAnnounce: string };

export function initCopyButtons(labels: CopyLabels): void {
  const live = document.querySelector<HTMLElement>("[data-live]");
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
    const original = button.textContent ?? "";
    let timer = 0;
    button.addEventListener("click", async () => {
      const root = button.closest("[data-copy-root]");
      const text = root?.querySelector("[data-copy-text]")?.textContent ?? "";
      let ok = true;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        ok = false;
        const range = document.createRange();
        const node = root?.querySelector("[data-copy-text]");
        if (node) {
          range.selectNodeContents(node);
          const sel = getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
      }
      button.textContent = ok ? labels.done : labels.failed;
      button.dataset.state = ok ? "done" : "failed";
      if (live) live.textContent = ok ? labels.announce : labels.failedAnnounce;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.textContent = original;
        delete button.dataset.state;
        if (live) live.textContent = "";
      }, 2000);
    });
  }
}
