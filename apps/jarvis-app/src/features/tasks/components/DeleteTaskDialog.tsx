import { Trash2 } from "lucide-react";
import { Button } from "../../../shared/ui/Button";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog";
import { pendingDelete } from "../deleteStore";
import { useManageTask } from "../hooks/useManageTask";

/** Deleting cannot be undone, so it asks once; archiving is the reversible way out. */
export function DeleteTaskDialog() {
  const pending = pendingDelete.use();
  const task = pending?.task ?? null;
  const members = pending?.memberIds ?? [];
  const { remove, archive } = useManageTask();
  const close = () => pendingDelete.set(null);
  return (
    <ConfirmDialog
      open={task !== null}
      onClose={close}
      title="Delete this chat?"
      description={task ? <>{members.length > 1 ? "All of its turns are deleted. " : ""}This can't be undone.</> : null}
      icon={Trash2}
      tone="danger"
      secondary={
        <Button
          variant="ghost"
          className="w-full ring-1 ring-line-strong ring-inset sm:w-auto"
          onClick={() => {
            if (task) archive(task, members);
            close();
          }}
        >
          Archive instead
        </Button>
      }
      actions={
        <>
          <Button variant="secondary" className="w-full ring-1 ring-line-strong ring-inset sm:w-auto" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="w-full ring-1 ring-danger/45 ring-inset sm:w-auto"
            onClick={() => {
              if (task) remove(task, members);
              close();
            }}
          >
            Delete
          </Button>
        </>
      }
    />
  );
}
