/**
 * For the Android shell's back gesture: closes the topmost thing the page has open, a menu or
 * popover first (one may sit in a sheet), then a sheet or dialog. True when something closed,
 * so the shell goes back a page only when nothing was open.
 */
export function closeTopmost(doc: Document = document): boolean {
  const menus = doc.querySelectorAll<HTMLElement>("[role=menu]");
  const menu = menus[menus.length - 1];
  if (menu) {
    const active = doc.activeElement;
    const target = active instanceof HTMLElement && menu.contains(active) ? active : menu;
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    return true;
  }
  const dialogs = doc.querySelectorAll<HTMLDialogElement>("dialog[open]");
  const dialog = dialogs[dialogs.length - 1];
  if (dialog) {
    // The same path as Escape: the dialog's cancel handler decides how it closes.
    if (dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) dialog.close();
    return true;
  }
  return false;
}

export function installBackGesture(): void {
  (window as Window & { jarvisBack?: () => boolean }).jarvisBack = () => closeTopmost();
}
