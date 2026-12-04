/** Desktop main pane with nothing selected. */
export function DesktopEmpty() {
  return (
    <div className="hidden h-full flex-col items-center justify-center gap-1 text-center wide:flex">
      <p className="text-sm font-medium">No task selected</p>
      <p className="max-w-xs text-sm text-muted">Pick a task, or start one. Answers, reports and charts stream in here as your computer works.</p>
    </div>
  );
}
