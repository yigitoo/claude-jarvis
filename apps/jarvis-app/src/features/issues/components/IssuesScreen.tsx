import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import type { Issue, IssueState, Todo, Workspace } from "@superskill/protocol";
import { CircleCheck, CircleDot, ExternalLink, FolderOpen, Github, ListTodo, MessageSquare, Plus, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "../../../shared/ui/Button";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { field } from "../../../shared/ui/fields";
import { IconButton } from "../../../shared/ui/IconButton";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Segmented } from "../../../shared/ui/Segmented";
import { SelectPill } from "../../../shared/ui/SelectPill";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useNow } from "../../../shared/hooks/useNow";
import { shortAgo } from "../../../shared/lib/format";
import { cx } from "../../../shared/lib/cx";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { useSettings } from "../../settings/store";
import { askJarvis, useIssueMutations, useIssues, useTodoMutations, useTodos } from "../hooks";

type Tab = "todo" | "github";
const TAB_KEY = "jarvis.issues.tab";

/** Per project: a quick to-do list kept by Jarvis, and the repository's GitHub issues. */
export function IssuesScreen() {
  const workspaces = useWorkspaces();
  const settings = useSettings();
  const list = workspaces.data ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const ws = list.find((w) => w.id === (picked ?? settings.workspaceId)) ?? list[0];
  const [tab, setTabState] = useState<Tab>(() => (localStorage.getItem(TAB_KEY) === "github" ? "github" : "todo"));
  const setTab = (t: Tab) => {
    localStorage.setItem(TAB_KEY, t);
    setTabState(t);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Issues" backHref={null} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="page-x flex w-full flex-col gap-5 pt-4 pb-10">
          <div className="flex items-center gap-2">
            {list.length ? (
              <div className="min-w-0 flex-1 [&>*]:max-w-full">
              <SelectPill
                label="Project"
                value={ws?.id ?? ""}
                options={list.map((w) => ({ value: w.id, label: w.name, group: w.host ? w.host.replace(/^[^@]*@/, "") : "This computer" }))}
                onChange={setPicked}
                icon={<FolderOpen className="size-3.5 text-muted" aria-hidden="true" />}
              />
              </div>
            ) : null}
            <Segmented<Tab>
              label="List"
              value={tab}
              options={[{ value: "todo", label: "To-do" }, { value: "github", label: "GitHub" }]}
              onChange={setTab}
              className="ml-auto w-44 shrink-0"
            />
          </div>
          {workspaces.isPending ? <Skeleton className="h-40" /> : null}
          {workspaces.isSuccess && !ws ? (
            <EmptyState icon={FolderOpen} title="No projects yet">Add a project first; each one keeps its own list.</EmptyState>
          ) : null}
          {ws ? tab === "todo" ? <TodoPanel key={ws.id} ws={ws} /> : <GithubPanel key={ws.id} ws={ws} /> : null}
        </div>
      </div>
    </div>
  );
}

const todoPrompt = (t: Todo) => `Do this to-do in this project, then tell me what changed:\n\n${t.title}`;
const issuePrompt = (repo: string | null, i: Issue) =>
  `Work on GitHub issue #${i.number}${repo ? ` in ${repo}` : ""}: "${i.title}".\nRead it with \`gh issue view ${i.number}${repo ? ` -R ${repo}` : ""} --comments\`, fix it, and tell me what you changed. Don't close the issue or push without asking.`;

function TodoPanel({ ws }: { ws: Workspace }) {
  const todos = useTodos(ws.id);
  const { add, patch, remove } = useTodoMutations(ws.id);
  const [, navigate] = useLocation();
  const [draft, setDraft] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    add.mutate(title, { onSuccess: () => setDraft("") });
  };
  const items = todos.data?.todos ?? [];
  const open = items.filter((t) => !t.done);
  const done = items.filter((t) => t.done);

  return (
    <section aria-label="To-do" className="flex flex-col gap-4">
      <form onSubmit={submit} className="flex gap-2">
        <label htmlFor="todo-new" className="sr-only">New to-do</label>
        <input id="todo-new" className={field} placeholder="Add a to-do" value={draft} maxLength={300} onChange={(e) => setDraft(e.target.value)} autoComplete="off" />
        <Button type="submit" variant="primary" disabled={!draft.trim()} loading={add.isPending}>
          <Plus className="size-4" aria-hidden="true" />
          Add
        </Button>
      </form>
      {todos.isError ? <Notice tone="danger" title="Couldn't load the list">{todos.error.message}</Notice> : null}
      {todos.isPending ? <Skeleton className="h-24" /> : null}
      {todos.isSuccess && items.length === 0 ? (
        <EmptyState icon={ListTodo} title="Nothing to do" compact>
          Write down what this project needs. Hand any item to Jarvis when you're ready.
        </EmptyState>
      ) : null}
      {open.length ? (
        <ul className="flex flex-col">
          {open.map((t) => (
            <TodoRow key={t.id} todo={t} onToggle={() => patch.mutate({ id: t.id, done: true })} onRemove={() => remove.mutate(t.id)} onAsk={() => askJarvis(ws, todoPrompt(t), navigate)} />
          ))}
        </ul>
      ) : null}
      {done.length ? (
        <div>
          <SectionHeader className="px-3" count={done.length}>Done</SectionHeader>
          <ul className="flex flex-col">
            {done.map((t) => (
              <TodoRow key={t.id} todo={t} onToggle={() => patch.mutate({ id: t.id, done: false })} onRemove={() => remove.mutate(t.id)} />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function TodoRow({ todo, onToggle, onRemove, onAsk }: { todo: Todo; onToggle: () => void; onRemove: () => void; onAsk?: () => void }) {
  return (
    <li className="group flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-surface-2">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
        <input type="checkbox" checked={todo.done} onChange={onToggle} className="size-4 shrink-0 accent-(--signal)" />
        <span className={cx("min-w-0 flex-1 text-sm break-words", todo.done && "text-subtle line-through")}>{todo.title}</span>
      </label>
      <div className="flex shrink-0 items-center opacity-100 pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100">
        {onAsk ? (
          <IconButton label="Ask Jarvis to do this" onClick={onAsk}>
            <Sparkles className="size-4" aria-hidden="true" />
          </IconButton>
        ) : null}
        <IconButton label="Remove" onClick={onRemove}>
          <Trash2 className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
    </li>
  );
}

const ghHint: Record<"no-repo" | "missing" | "signed-out", { title: string; body: string }> = {
  "no-repo": { title: "Not a GitHub project", body: "This project has no GitHub remote. Use the To-do list, or push it to GitHub first." },
  missing: { title: "GitHub CLI isn't installed", body: "Install gh on the computer this project lives on (brew install gh, or apt install gh), then sign in with gh auth login." },
  "signed-out": { title: "GitHub CLI is signed out", body: "Run gh auth login on the computer this project lives on, then come back." },
};

function GithubPanel({ ws }: { ws: Workspace }) {
  const [state, setState] = useState<IssueState>("open");
  const issues = useIssues(ws.id, state, true);
  const { create, setState: changeState } = useIssueMutations(ws.id);
  const [composing, setComposing] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [, navigate] = useLocation();
  const now = useNow(60_000);
  const data = issues.data;
  const ready = data?.status === "ready";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    create.mutate({ title: title.trim(), body }, { onSuccess: () => { setTitle(""); setBody(""); setComposing(false); } });
  };

  return (
    <section aria-label="GitHub issues" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<IssueState> label="State" value={state} options={[{ value: "open", label: "Open" }, { value: "closed", label: "Closed" }]} onChange={setState} className="w-44" />
        {data?.repo ? (
          <a href={`https://github.com/${data.repo}/issues`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg">
            <Github className="size-3.5" aria-hidden="true" />
            {data.repo}
          </a>
        ) : null}
        {ready && !composing ? (
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setComposing(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            New issue
          </Button>
        ) : null}
      </div>

      {composing ? (
        <form onSubmit={submit} className="flex flex-col gap-2 rounded-lg bg-surface-2/60 p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">New issue{data?.repo ? ` in ${data.repo}` : ""}</span>
            <IconButton label="Cancel" onClick={() => setComposing(false)}>
              <X className="size-4" aria-hidden="true" />
            </IconButton>
          </div>
          <label htmlFor="issue-title" className="sr-only">Title</label>
          <input id="issue-title" className={field} placeholder="Title" value={title} maxLength={256} onChange={(e) => setTitle(e.target.value)} autoFocus autoComplete="off" />
          <label htmlFor="issue-body" className="sr-only">Description</label>
          <textarea id="issue-body" className={cx(field, "min-h-28 resize-y")} placeholder="Description (Markdown)" value={body} onChange={(e) => setBody(e.target.value)} />
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" disabled={!title.trim()} loading={create.isPending}>Open issue</Button>
          </div>
        </form>
      ) : null}

      {issues.isError ? (
        <Notice tone="danger" title="Couldn't reach GitHub" action={<Button size="sm" onClick={() => void issues.refetch()}>Try again</Button>}>{issues.error.message}</Notice>
      ) : null}
      {issues.isPending ? <Skeleton className="h-40" /> : null}
      {data && data.status !== "ready" ? <Notice tone="neutral" title={ghHint[data.status].title}>{ghHint[data.status].body}</Notice> : null}
      {ready && data.issues.length === 0 ? (
        <EmptyState icon={state === "open" ? CircleCheck : CircleDot} title={state === "open" ? "No open issues" : "No closed issues"} compact />
      ) : null}
      {ready && data.issues.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {data.issues.map((i) => (
            <li key={i.number} className="group flex items-start gap-3 px-2 py-3">
              {i.state === "open" ? <CircleDot className="mt-0.5 size-4 shrink-0 text-success-text" aria-label="Open" /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-muted" aria-label="Closed" />}
              <div className="min-w-0 flex-1">
                <a href={i.url} target="_blank" rel="noreferrer" className="text-sm font-medium break-words hover:underline">{i.title}</a>
                {i.labels.length ? (
                  <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                    {i.labels.map((l) => (
                      <span key={l.name} className="rounded-full px-2 py-0.5 text-[11px] leading-none font-medium ring-1" style={{ color: `#${l.color}`, backgroundColor: `#${l.color}1f`, ["--tw-ring-color" as string]: `#${l.color}55` }}>
                        {l.name}
                      </span>
                    ))}
                  </span>
                ) : null}
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-subtle">
                  <span className="tabular-nums">#{i.number}</span>
                  {i.author ? <span>{i.author}</span> : null}
                  <span>{shortAgo(i.updatedAt, now)}</span>
                  {i.comments ? (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <MessageSquare className="size-3" aria-hidden="true" />
                      {i.comments}
                    </span>
                  ) : null}
                </p>
              </div>
              <div className="flex shrink-0 items-center opacity-100 pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100">
                {i.state === "open" ? (
                  <IconButton label="Ask Jarvis to work on it" onClick={() => askJarvis(ws, issuePrompt(data.repo, i), navigate)}>
                    <Sparkles className="size-4" aria-hidden="true" />
                  </IconButton>
                ) : null}
                <IconButton label={i.state === "open" ? "Close issue" : "Reopen issue"} disabled={changeState.isPending} onClick={() => changeState.mutate({ number: i.number, state: i.state === "open" ? "closed" : "open" })}>
                  {i.state === "open" ? <CircleCheck className="size-4" aria-hidden="true" /> : <RotateCcw className="size-4" aria-hidden="true" />}
                </IconButton>
                <a href={i.url} target="_blank" rel="noreferrer" aria-label="Open on GitHub" title="Open on GitHub" className="pressable inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8">
                  <ExternalLink className="size-4" aria-hidden="true" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
