import { Notice } from "../../../shared/ui/Notice";

export function InvalidContent({ kind, detail }: { kind: string; detail?: string }) {
  return (
    <div className="p-5">
      <Notice tone="danger" title={`This ${kind} artifact can't be shown`}>
        {detail ?? "Its content doesn't match the expected format."}
      </Notice>
    </div>
  );
}
