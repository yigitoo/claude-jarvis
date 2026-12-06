import { useState, type FormEvent } from "react";
import { ProjectFolderNameSchema } from "@superskill/protocol";
import { cx } from "../../shared/lib/cx";
import { Button } from "../../shared/ui/Button";
import { Field, field } from "../../shared/ui/fields";
import { Sheet } from "../../shared/ui/Sheet";
import { useEnvironmentMutations } from "./hooks";

/**
 * A new, empty project: Jarvis makes ~/.jarvis/projects/<name> with git, on this computer or on
 * the server the current project lives on, and selects it.
 */
export function NewProjectSheet({ open, onClose, host }: { open: boolean; onClose: () => void; host?: string }) {
  const { create } = useEnvironmentMutations();
  const [name, setName] = useState("");
  const valid = ProjectFolderNameSchema.safeParse(name).success;
  const where = host ? host.replace(/^[^@]*@/, "") : "this computer";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid || create.isPending) return;
    create.mutate({ name: name.trim(), ...(host ? { host } : {}) }, { onSuccess: () => (setName(""), onClose()) });
  };
  return (
    <Sheet open={open} onClose={onClose} title={`New project on ${where}`} description={`An empty folder with git, in ~/.jarvis/projects on ${where}. Ask Jarvis to build in it next.`}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-4 pt-1 pb-5">
        <Field label="Name" error={name && !valid ? "Letters, digits, - _ or ., up to 64" : null}>
          <input
            className={cx(field, "font-mono")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="my-app"
            aria-invalid={!!name && !valid}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            maxLength={64}
            autoFocus
          />
        </Field>
        <Button type="submit" disabled={!valid} loading={create.isPending} className="self-end">
          Create
        </Button>
      </form>
    </Sheet>
  );
}
