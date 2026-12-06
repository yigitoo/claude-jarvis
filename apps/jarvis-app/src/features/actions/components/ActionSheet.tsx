import { useState, type FormEvent } from "react";
import type { Action, MediaCommand, TaskMode } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { Segmented } from "../../../shared/ui/Segmented";
import { Sheet } from "../../../shared/ui/Sheet";
import { Switch } from "../../../shared/ui/Switch";
import { useWorkspaceSelection } from "../../tasks/hooks/useWorkspaceSelection";
import { modeLabel } from "../../tasks/labels";
import { useActionMutations } from "../hooks/useActions";
import { actionIcon } from "../labels";
import { field, Field } from "../../../shared/ui/fields";

type Kind = Action["kind"];


const kinds: { kind: Kind; title: string; hint: string }[] = [
  { kind: "open-app", title: "Open an app", hint: "Spotify, Figma, Slack" },
  { kind: "open-url", title: "Open a website", hint: "A dashboard or doc" },
  { kind: "task", title: "Ask Jarvis", hint: "A saved prompt" },
  { kind: "media", title: "Media key", hint: "Play, skip, volume" },
  { kind: "open-path", title: "Open a file", hint: "Inside a project" },
];

const media: { value: MediaCommand; label: string }[] = [
  { value: "play-pause", label: "Play / pause" },
  { value: "next", label: "Next" },
  { value: "previous", label: "Previous" },
  { value: "volume-up", label: "Volume up" },
  { value: "volume-down", label: "Volume down" },
  { value: "mute", label: "Mute" },
];

const targetCopy: Partial<Record<Kind, { label: string; placeholder: string; hint?: string }>> = {
  "open-app": { label: "App name", placeholder: "Spotify", hint: "As it is called in Applications." },
  "open-url": { label: "Address", placeholder: "https://github.com/notifications" },
  "open-path": { label: "Path", placeholder: "~/code/my-app/README.md", hint: "It has to be inside a project you allowed." },
};


/** Define a one-step action from the app: pick what it does, name it, give it a phrase. */
export function ActionSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { create } = useActionMutations();
  const { list, selected } = useWorkspaceSelection();
  const [kind, setKind] = useState<Kind>("open-app");
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [command, setCommand] = useState<MediaCommand>("play-pause");
  const [phrase, setPhrase] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [mode, setMode] = useState<TaskMode>("ask");

  const ws = workspaceId || selected?.id || "";
  const url = kind !== "open-url" || /^https?:\/\/\S+$/i.test(target.trim());
  const ready = name.trim() && (kind === "task" ? prompt.trim() && ws : kind === "media" ? true : target.trim() && url);

  const reset = () => {
    setName("");
    setTarget("");
    setPhrase("");
    setPrompt("");
    setConfirm(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    create.mutate(
      {
        name: name.trim(),
        kind,
        target: kind === "media" ? command : kind === "task" ? "" : target.trim(),
        phrases: phrase.trim() ? [phrase.trim()] : [],
        confirm,
        ...(kind === "task" ? { task: { workspaceId: ws, prompt: prompt.trim(), mode } } : {}),
      },
      { onSuccess: close },
    );
  };

  const copy = targetCopy[kind];
  return (
    <Sheet open={open} onClose={close} title="New action" description="One tap, one phrase or one gesture, and your computer does it.">
      <form onSubmit={submit} className="flex flex-col gap-5 p-4">
        <div role="radiogroup" aria-label="What it does" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {kinds.map((k) => {
            const Icon = actionIcon[k.kind];
            const on = k.kind === kind;
            return (
              <button
                key={k.kind}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(k.kind)}
                className={cx(
                  "pressable flex flex-col items-start gap-2 rounded-lg p-3 text-left ring-1 transition-colors",
                  on ? "bg-surface-2 ring-fg/70" : "ring-line hover:bg-surface-2/60 hover:ring-line-strong",
                )}
              >
                <Icon className={cx("size-5", on ? "text-fg" : "text-muted")} strokeWidth={1.75} aria-hidden="true" />
                <span className="flex flex-col">
                  <span className="text-sm font-medium text-fg">{k.title}</span>
                  <span className="text-xs text-subtle">{k.hint}</span>
                </span>
              </button>
            );
          })}
        </div>

        <Field label="Name">
          <input data-autofocus className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "task" ? "Standup report" : kind === "media" ? "Pause music" : "Spotify"} maxLength={60} required />
        </Field>

        {copy ? (
          <Field label={copy.label} hint={copy.hint} error={kind === "open-url" && target && !url ? "Start with https://" : null}>
            <input className={field} aria-invalid={kind === "open-url" && !!target && !url} value={target} onChange={(e) => setTarget(e.target.value)} placeholder={copy.placeholder} maxLength={500} inputMode={kind === "open-url" ? "url" : undefined} />
          </Field>
        ) : null}

        {kind === "media" ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">Key</span>
            <div role="radiogroup" aria-label="Key" className="flex flex-wrap gap-1.5">
              {media.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={command === m.value}
                  onClick={() => setCommand(m.value)}
                  className={cx("pressable rounded-full px-3 py-1.5 text-sm ring-1 transition-colors", command === m.value ? "bg-fg text-bg ring-fg" : "text-muted ring-line hover:text-fg")}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {kind === "task" ? (
          <>
            <Field label="What should Jarvis do?">
              <textarea className={`${field} min-h-24 resize-y leading-relaxed`} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Summarise yesterday's commits and open PRs." maxLength={4000} />
            </Field>
            <Field label="Project">
              <select className={field} value={ws} onChange={(e) => setWorkspaceId(e.target.value)}>
                {list.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">Mode</span>
              <Segmented label="Mode" value={mode} onChange={setMode} options={(["ask", "plan", "build"] as const).map((v) => ({ value: v, label: modeLabel[v] }))} />
            </div>
          </>
        ) : null}

        <Field label="Voice phrase (optional)" hint="Say it after the wake word, in any language you speak.">
          <input className={field} value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder={name ? `open ${name.toLowerCase()}` : "open spotify"} maxLength={80} />
        </Field>

        <Switch checked={confirm} onChange={setConfirm} label="Ask before running" description="Shows a confirmation first, for anything you don't want to fire by accident." />

        <div className="grid grid-cols-2 gap-2">
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary" loading={create.isPending} disabled={!ready}>
            Add action
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
