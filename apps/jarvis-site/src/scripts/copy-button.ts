/** Copy buttons: Clipboard API, a visible "Copied" state, and a polite announcement. */
export function initCopyButtons(labels: { done: string; failed: string; announce: string }): void {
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
      if (live && ok) live.textContent = labels.announce;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.textContent = original;
        delete button.dataset.state;
        if (live) live.textContent = "";
      }, 2000);
    });
  }
}
