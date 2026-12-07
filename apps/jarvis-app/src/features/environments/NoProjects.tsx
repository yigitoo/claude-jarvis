import { useState } from "react";
import { FolderOpen, Plus } from "lucide-react";
import { Button } from "../../shared/ui/Button";
import { EmptyState } from "../../shared/ui/EmptyState";
import { NewProjectSheet } from "./NewProjectSheet";

/**
 * First run, or every project removed: say what a project is and offer the two ways in, a new one
 * from here or an existing folder allowed on the computer.
 */
export function NoProjects({ compact }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <EmptyState
        icon={FolderOpen}
        title="No projects yet"
        compact={compact}
        action={
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            New project
          </Button>
        }
      >
        Projects are the folders Jarvis may work in. Start a new one here, or allow an existing folder on the computer with{" "}
        <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-xs text-fg">jarvis workspace add &lt;folder&gt;</code>.
      </EmptyState>
      <NewProjectSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
