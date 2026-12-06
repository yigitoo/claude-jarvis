import { useState, type FormEvent } from "react";
import { templateFields, type EmailTemplate } from "@superskill/protocol";
import { Button } from "../../../shared/ui/Button";
import { Sheet } from "../../../shared/ui/Sheet";
import { useTemplateMutations } from "../hooks";
import { Field, field } from "../../../shared/ui/fields";

/** Create or edit a saved email. {{name}}-style words become fields to fill when it is used. */
export function TemplateSheet({ open, onClose, editing, initial }: { open: boolean; onClose: () => void; editing?: EmailTemplate | null; initial?: { subject: string; body: string } }) {
  const { save } = useTemplateMutations();
  const [name, setName] = useState(editing?.name ?? "");
  const [subject, setSubject] = useState(editing?.subject ?? initial?.subject ?? "");
  const [body, setBody] = useState(editing?.body ?? initial?.body ?? "");
  const fields = templateFields(`${subject}\n${body}`);
  const ready = name.trim() && body.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    save.mutate({ ...(editing ? { id: editing.id } : {}), body: { name: name.trim(), subject, body } }, { onSuccess: onClose });
  };

  return (
    <Sheet open={open} onClose={onClose} title={editing ? "Edit template" : "New template"} description="Write {{name}} where a word changes each time; you fill it in when you use the template.">
      <form onSubmit={submit} className="flex flex-col gap-4 p-4">
        <Field label="Template name">
          <input data-autofocus className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Meeting follow-up" maxLength={80} />
        </Field>
        <Field label="Subject">
          <input className={field} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Following up on {{topic}}" maxLength={300} />
        </Field>
        <Field label="Message" hint={fields.length ? `Fields: ${fields.join(", ")}` : "Tip: {{name}}, {{company}}, {{date}}…"}>
          <textarea className={`${field} min-h-40 resize-y leading-relaxed`} value={body} onChange={(e) => setBody(e.target.value)} placeholder={"Hi {{name}},\n\nThanks for your time today…"} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!ready} loading={save.isPending}>
            {editing ? "Save" : "Add template"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
