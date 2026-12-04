import { Button } from "../../../shared/ui/Button";
import { Sheet } from "../../../shared/ui/Sheet";
import { pendingConfirm } from "../confirmStore";
import { useRunAction } from "../hooks/useActions";
import { actionKindLabel } from "../labels";

export function ConfirmActionDialog() {
  const pending = pendingConfirm.use();
  const run = useRunAction();
  const close = () => pendingConfirm.set(null);
  if (!pending) return null;
  const { action, via } = pending;
  return (
    <Sheet open onClose={close} title={`Run "${action.name}"?`} description={`${actionKindLabel[action.kind]} · ${action.target}`}>
      <div className="grid grid-cols-2 gap-2 p-4">
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="primary"
          loading={run.isPending}
          onClick={() => run.mutate({ action, via }, { onSettled: close })}
        >
          Run
        </Button>
      </div>
    </Sheet>
  );
}
