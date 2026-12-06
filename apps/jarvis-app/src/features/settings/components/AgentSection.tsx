import { useLocation } from "wouter";
import { Check, Download } from "lucide-react";
import type { AgentId, AgentInfo } from "@superskill/protocol";
import { newIdempotencyKey } from "../../../shared/api";
import { cx } from "../../../shared/lib/cx";
import { toast } from "../../../shared/toast/toast";
import { Button } from "../../../shared/ui/Button";
import { useAgents } from "../../computer/hooks/useComputer";
import { AgentApprovalNote } from "../../composer/components/AgentApprovalNote";
import { useCreateTask } from "../../tasks/hooks/useTasks";
import { useWorkspaceSelection } from "../../tasks/hooks/useWorkspaceSelection";
import { updateSettings, useSettings } from "../store";
import { SettingsGroup } from "./SettingsGroup";
import { BrandMark } from "../../../shared/brand/BrandMark";

/** How each agent gets onto a computer; the setup task follows this, asking before each step. */
const install: Partial<Record<AgentId, { what: string; steps: string }>> = {
  codex: { what: "OpenAI Codex CLI", steps: "Install it with `npm install -g @openai/codex` (or `brew install codex`), then run `codex login` and tell me what I need to do to finish signing in." },
  gemini: { what: "Gemini CLI", steps: "Install it with `npm install -g @google/gemini-cli` (or `brew install gemini-cli`), then explain how I sign in with my Google account." },
  opencode: { what: "opencode", steps: "Install it with `brew install sst/tap/opencode` or `npm install -g opencode-ai`, then show me how to connect a model provider." },
  "claude-code": { what: "Claude Code", steps: "Install it with `npm install -g @anthropic-ai/claude-code`, then explain how I sign in." },
};

function status(a: AgentInfo): string {
  if (!a.available) return "Not set up on this computer";
  return a.supportsApprovals ? "Ready · asks you before risky steps" : "Ready · runs in its own sandbox";
}

/**
 * The coding agents on this computer, as one list: pick the one new tasks use, or set up a
 * missing one. Setup is an ordinary Jarvis task, so every install step waits for your approval.
 */
export function AgentSection() {
  const settings = useSettings();
  const { agents, defaultAgent } = useAgents();
  const { selected } = useWorkspaceSelection();
  const create = useCreateTask();
  const [, navigate] = useLocation();
  if (agents.length === 0) return null;
  const current = settings.agent ?? defaultAgent?.id ?? null;

  const setUp = (a: AgentInfo) => {
    const how = install[a.id];
    if (!selected) return toast("Pick a project first", "danger", { description: "The setup task runs in one of your projects." });
    create.mutate(
      {
        req: {
          workspaceId: selected.id,
          mode: "build",
          prompt: `Set up ${how?.what ?? a.name} on this computer so Jarvis can use it as a coding agent. ${how?.steps ?? `Install the ${a.name} command-line tool and sign it in.`} Check it works with \`--version\` at the end. Ask before anything that needs my password.`,
        },
        idempotencyKey: newIdempotencyKey(),
      },
      {
        onSuccess: (t) => {
          toast(`Setting up ${a.name}`, "info", { description: "Each install step asks you first." });
          navigate(`/t/${t.id}`);
        },
        onError: (e) => toast(`Couldn't start the setup`, "danger", { description: e.message }),
      },
    );
  };

  return (
    <SettingsGroup title="Agents">
      <p className="py-3 text-xs leading-relaxed text-muted">The tool that does the work. New chats use the one you pick; set up others with one tap.</p>
      <ul role="radiogroup" aria-label="Agent for new chats" className="-mx-3 flex flex-col py-1.5">
        {agents.map((a) => {
          const on = a.available && a.id === current;
          return (
            <li key={a.id} className="flex min-h-14 items-center gap-3 rounded-md px-3 py-2.5">
              <span
                aria-hidden="true"
                className={cx(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 ring-1 ring-line",
                  !a.available && "opacity-45 grayscale",
                )}
              >
                <BrandMark brand={a.id} className="size-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{a.name}</span>
                <span className="truncate text-xs text-muted">{status(a)}</span>
              </span>
              {a.available ? (
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`Use ${a.name} for new tasks`}
                  onClick={() => updateSettings({ agent: a.id })}
                  className={cx(
                    "pressable inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 transition-colors",
                    on ? "bg-fg text-bg ring-fg" : "text-muted ring-line hover:text-fg hover:ring-line-strong",
                  )}
                >
                  {on ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" /> : null}
                  {on ? "In use" : "Use"}
                </button>
              ) : (
                <Button size="sm" onClick={() => setUp(a)} loading={create.isPending && create.variables?.req.prompt.includes(install[a.id]?.what ?? a.name)}>
                  <Download className="size-3.5" strokeWidth={2} aria-hidden="true" />
                  Set up
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="py-3 empty:hidden">
        <AgentApprovalNote agent={settings.agent} />
      </div>
    </SettingsGroup>
  );
}
