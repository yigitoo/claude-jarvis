import { useMemo, useState, type ComponentType } from "react";
import { Archive, ArrowLeft, BookOpen, Gauge, Info, KeyRound, Laptop, Mail, Mic, Palette, ScrollText, Search, Server, Smartphone, Sparkles, Hand, X, type LucideIcon } from "lucide-react";
import { useLocation, useParams } from "wouter";
import { useModalDialog } from "../../../shared/hooks/useModalDialog";
import { cx } from "../../../shared/lib/cx";
import { AboutSection } from "./AboutSection";
import { AgentSection } from "./AgentSection";
import { AppearanceSection } from "./AppearanceSection";
import { ComputerSection } from "./ComputerSection";
import { DevicesSection } from "./DevicesSection";
import { EmailSection } from "./EmailSection";
import { EnvironmentsSection } from "./EnvironmentsSection";
import { VaultSection } from "./VaultSection";
import { GesturesSection } from "./GesturesSection";
import { SettingsPaneTitle } from "./SettingsGroup";
import { UsageSection } from "./UsageSection";
import { LogsSection } from "./LogsSection";
import { MemorySection } from "./MemorySection";
import { ArchivedSection } from "./ArchivedSection";
import { VoiceSection } from "./VoiceSection";

export interface SettingsSection {
  id: string;
  label: string;
  icon: LucideIcon;
  keywords: string;
  Body: ComponentType;
}

/** The dialog's side menu, in groups like Claude's own settings. */
export const SETTINGS_SECTIONS: readonly (readonly SettingsSection[])[] = [
  [
    { id: "computer", label: "Computer", icon: Laptop, keywords: "daemon pair github update", Body: ComputerSection },
    { id: "memory", label: "Memory", icon: BookOpen, keywords: "brain remember forget profile preferences projects people notes", Body: MemorySection },
    { id: "archived", label: "Archived chats", icon: Archive, keywords: "archive restore old conversations history", Body: ArchivedSection },
    { id: "usage", label: "Usage", icon: Gauge, keywords: "plan limits percent quota weekly session claude", Body: UsageSection },
    { id: "devices", label: "Devices", icon: Smartphone, keywords: "phone paired revoke", Body: DevicesSection },
  ],
  [
    { id: "agents", label: "Agents", icon: Sparkles, keywords: "claude codex gemini model mode", Body: AgentSection },
    { id: "environments", label: "Environments", icon: Server, keywords: "ssh server host remote", Body: EnvironmentsSection },
    { id: "email", label: "Email", icon: Mail, keywords: "smtp gmail account send", Body: EmailSection },
    { id: "vault", label: "Passwords", icon: KeyRound, keywords: "vault password login secret 2fa totp authenticator token credentials", Body: VaultSection },
  ],
  [
    { id: "voice", label: "Voice", icon: Mic, keywords: "dictation wake word speak tts language", Body: VoiceSection },
    { id: "gestures", label: "Gestures", icon: Hand, keywords: "camera hand", Body: GesturesSection },
    { id: "appearance", label: "Appearance", icon: Palette, keywords: "theme dark light accent font text size chat line spacing code editor syntax colors gruvbox", Body: AppearanceSection },
  ],
  [
    { id: "logs", label: "Logs", icon: ScrollText, keywords: "daemon log errors warnings debug output", Body: LogsSection },
    { id: "about", label: "About", icon: Info, keywords: "version licence", Body: AboutSection },
  ],
];
const ALL = SETTINGS_SECTIONS.flat();

/** Sections whose name or keywords hold every word of the filter. */
export function filterSections(q: string): readonly (readonly SettingsSection[])[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return SETTINGS_SECTIONS;
  return SETTINGS_SECTIONS.map((g) => g.filter((s) => words.every((w) => `${s.label} ${s.keywords}`.toLowerCase().includes(w)))).filter((g) => g.length > 0);
}

/**
 * Settings as a dialog over the app, as Claude shows its own: a side menu of sections and the
 * chosen one beside it. On a phone the menu fills the screen and a section opens over it.
 * /settings opens it (the first section on a wide screen); /settings/<id> opens a section.
 */
export function SettingsScreen() {
  const params = useParams<{ section?: string }>();
  const [, navigate] = useLocation();
  const [q, setQ] = useState("");
  const close = () => (window.history.length > 1 ? window.history.back() : navigate("/"));
  const { ref, onCancel } = useModalDialog(true, close);
  const current = ALL.find((s) => s.id === params.section) ?? null;
  const shown = current ?? ALL[0]!;
  const groups = useMemo(() => filterSections(q), [q]);
  const open = (id: string) => navigate(`/settings/${id}`, { replace: true });

  return (
    <dialog ref={ref} aria-label="Settings" onCancel={onCancel} className="jv-sheet" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="flex h-full items-stretch justify-center sm:items-center sm:p-8" onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="jv-sheet-panel safe-top safe-bottom flex h-full w-full flex-col overflow-hidden bg-bg sm:h-[min(780px,calc(100dvh-4rem))] sm:max-w-5xl sm:rounded-xl sm:bg-surface sm:shadow-[0_30px_80px_-20px_oklch(0_0_0/0.6)] sm:ring-1 sm:ring-line">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3 sm:px-5">
            {current ? (
              <button type="button" onClick={() => navigate("/settings", { replace: true })} aria-label="All settings" className="pressable inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg sm:hidden">
                <ArrowLeft className="size-5" strokeWidth={2} aria-hidden="true" />
              </button>
            ) : null}
            <h1 className="flex-1 text-base font-semibold">
              <span className={cx(current && "max-sm:hidden")}>Settings</span>
              {current ? <span className="sm:hidden">{current.label}</span> : null}
            </h1>
            <button type="button" onClick={close} aria-label="Close settings" title="Close" className="pressable inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8">
              <X className="size-5" strokeWidth={2} aria-hidden="true" />
            </button>
          </header>
          <div className="flex min-h-0 flex-1">
            <nav aria-label="Settings sections" className={cx("flex min-h-0 w-full shrink-0 flex-col gap-3 overflow-y-auto border-line p-3 sm:w-60 sm:border-r", current && "max-sm:hidden")}>
              <label className="flex h-10 items-center gap-2 rounded-md bg-surface-2 px-3 text-sm sm:bg-bg/40">
                <Search className="size-4 shrink-0 text-subtle" strokeWidth={2} aria-hidden="true" />
                <span className="sr-only">Search settings</span>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="min-w-0 flex-1 bg-transparent placeholder:text-subtle focus:outline-none" />
              </label>
              {groups.map((g, i) => (
                <ul key={i} className={cx("flex flex-col gap-0.5", i > 0 && "border-t border-line pt-3")}>
                  {g.map((s) => {
                    const on = s.id === shown.id;
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => open(s.id)}
                          aria-current={on ? "page" : undefined}
                          className={cx(
                            "pressable flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left text-[15px] pointer-fine:min-h-9 pointer-fine:text-sm",
                            on ? "sm:bg-surface-2 sm:font-medium sm:text-fg" : "text-fg/85 hover:bg-surface-2",
                          )}
                        >
                          <s.icon className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                          {s.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ))}
              {groups.length === 0 ? <p className="px-3 text-sm text-muted">Nothing matches.</p> : null}
            </nav>
            <section aria-label={shown.label} className={cx("min-h-0 flex-1 overflow-y-auto", !current && "max-sm:hidden")}>
              <div className="flex flex-col gap-4 px-4 pt-5 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-8">
                <h2 className="text-lg font-semibold max-sm:hidden">{shown.label}</h2>
                <SettingsPaneTitle.Provider value={shown.label}>
                  <shown.Body />
                </SettingsPaneTitle.Provider>
              </div>
            </section>
          </div>
        </div>
      </div>
    </dialog>
  );
}
