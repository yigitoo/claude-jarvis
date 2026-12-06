import { Zap } from "lucide-react";
import { Button } from "../../../shared/ui/Button";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog";
import { pendingConfirm } from "../confirmStore";
import { useRunAction } from "../hooks/useActions";
import { actionKindLabel } from "../labels";

/** The saved prompt or target, short enough for one dialog line. */
const clip = (text: string, max = 140) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export function ConfirmActionDialog() {
  const pending = pendingConfirm.use();
  const run = useRunAction();
  const close = () => pendingConfirm.set(null);
  return (
    <ConfirmDialog
      open={pending !== null}
      onClose={close}
      title={pending ? `Run "${pending.action.name}"?` : ""}
      description={pending ? pending.action.target ? `${actionKindLabel[pending.action.kind]} · ${clip(pending.action.target)}` : actionKindLabel[pending.action.kind] : null}
      icon={Zap}
      actions={
        <>
          <Button variant="secondary" className="w-full ring-1 ring-line-strong ring-inset sm:w-auto" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="w-full sm:w-auto"
            loading={run.isPending}
            onClick={() => pending && run.mutate({ action: pending.action, via: pending.via }, { onSettled: close })}
          >
            Run
          </Button>
        </>
      }
    />
  );
}
