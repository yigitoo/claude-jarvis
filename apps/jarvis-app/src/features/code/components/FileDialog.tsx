import { Component, lazy, Suspense, type ReactNode } from "react";
import { toast } from "../../../shared/toast/toast";
import { closeFileDialog, fileDialog } from "../fileDialog";

// The dialog pulls in CodeMirror (~500 kB): load it the first time a file is opened, not at startup.
const FileDialogBody = lazy(() => import("./FileDialogBody").then((m) => ({ default: m.FileDialogBody })));

/**
 * The popup lives in the Shell, outside the screen error boundary: if its code cannot be fetched
 * (a dropped connection), close it and say so instead of taking the whole app down.
 */
class FileDialogBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    toast("Couldn't open the file", "danger", { description: "The editor didn't load. Check the connection and try again." });
    closeFileDialog();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The popup for a file opened from a chat; nothing until one is opened. */
export function FileDialogHost() {
  const open = fileDialog.use();
  if (!open) return null;
  const key = `${open.workspaceId}:${open.path}`;
  return (
    <FileDialogBoundary key={key}>
      <Suspense fallback={null}>
        <FileDialogBody key={key} workspaceId={open.workspaceId} path={open.path} />
      </Suspense>
    </FileDialogBoundary>
  );
}
