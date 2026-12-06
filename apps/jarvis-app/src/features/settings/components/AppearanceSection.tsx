import { cx } from "../../../shared/lib/cx";
import { JarvisMark } from "../../../shared/ui/JarvisMark";
import { Segmented } from "../../../shared/ui/Segmented";
import { Switch } from "../../../shared/ui/Switch";
import {
  ACCENTS,
  CHAT_SIZE_MAX,
  CHAT_SIZE_MIN,
  applyAccent,
  applyChatText,
  applyTheme,
  getSettings,
  pickEditorTheme,
  updateSettings,
  useSettings,
  type Accent,
  type ChatFont,
  type ChatLeading,
  type Settings,
  type Theme,
} from "../store";
import { SettingsGroup } from "./SettingsGroup";
import { SelectPill } from "../../../shared/ui/SelectPill";
import { EDITOR_THEMES, type EditorThemeChoice, type EditorThemeId } from "../../code/themes/ids";

const modes: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const ACCENT_LABELS: Record<Accent, string> = {
  ember: "Ember",
  arc: "Arc",
  violet: "Violet",
  emerald: "Emerald",
  crimson: "Crimson",
  mono: "Mono",
};

const fonts: { value: ChatFont; label: string }[] = [
  { value: "system", label: "System" },
  { value: "serif", label: "Serif" },
  { value: "rounded", label: "Rounded" },
  { value: "mono", label: "Mono" },
];

const leadings: { value: ChatLeading; label: string }[] = [
  { value: "tight", label: "Tight" },
  { value: "normal", label: "Normal" },
  { value: "relaxed", label: "Relaxed" },
];

/** Saves a chat text setting and applies it to the page at once. */
function setChatText(patch: Partial<Pick<Settings, "chatFont" | "chatSize" | "chatLeading">>) {
  updateSettings(patch);
  applyChatText(getSettings());
}

/** Theme: light/dark/system plus the accent colour, the chat's text, then the code editor's colours. All apply the moment they're picked. */
export function AppearanceSection() {
  return (
    <>
      <ThemeGroup />
      <ChatTextGroup />
      <EditorThemeGroup />
    </>
  );
}

/** The chat's reading text: font, size and line spacing, with a sample that wears them. */
function ChatTextGroup() {
  const { chatFont, chatSize, chatLeading, showDigest } = useSettings();
  const changed = chatFont !== "system" || chatSize !== 100 || chatLeading !== "normal";
  return (
    <SettingsGroup title="Chat text">
      <div className="flex min-h-14 items-center justify-between gap-4 py-2">
        <span className="text-sm font-medium">Font</span>
        <Segmented label="Chat font" value={chatFont} options={fonts} className="w-72" onChange={(f) => setChatText({ chatFont: f })} />
      </div>
      <label className="flex min-h-14 items-center justify-between gap-4 py-2">
        <span className="text-sm font-medium">Size</span>
        <span className="flex w-72 items-center gap-3">
          <span aria-hidden="true" className="text-xs text-subtle">
            A
          </span>
          <input
            type="range"
            min={CHAT_SIZE_MIN}
            max={CHAT_SIZE_MAX}
            step={5}
            value={chatSize}
            aria-valuetext={`${chatSize}%`}
            onChange={(e) => setChatText({ chatSize: Number(e.target.value) })}
            className="min-w-0 flex-1 accent-[var(--signal)]"
          />
          <span aria-hidden="true" className="text-lg text-subtle">
            A
          </span>
          <span className="w-11 text-right font-mono text-xs text-muted tabular-nums">%{chatSize}</span>
        </span>
      </label>
      <div className="flex min-h-14 items-center justify-between gap-4 py-2">
        <span className="text-sm font-medium">Line spacing</span>
        <Segmented label="Line spacing" value={chatLeading} options={leadings} className="w-72" onChange={(l) => setChatText({ chatLeading: l })} />
      </div>
      <Switch
        checked={showDigest}
        onChange={(v) => updateSettings({ showDigest: v })}
        label="Show digest"
        description="The decisions, files and follow-ups list under each reply. Memory keeps it either way."
      />
      <div className="flex flex-col gap-3 py-3.5">
        <div aria-label="Preview" className="flex flex-col gap-3 rounded-md bg-surface-2 p-4 ring-1 ring-line">
          <p className="chat-text self-end rounded-lg rounded-br-sm bg-surface-3 px-3.5 py-2">Bugün neler yaptık?</p>
          <div className="prose-jv">
            <p>
              Sohbet genişliğini artırdım, artefakt görüntüleyicisi artık bütün sayfaları gösteriyor. Kod dosyalarının <code>.ts</code>, <code>.go</code> ve <code>.rs</code> ikonları da ayrı.
            </p>
          </div>
        </div>
        {changed ? (
          <button type="button" onClick={() => setChatText({ chatFont: "system", chatSize: 100, chatLeading: "normal" })} className="self-start text-xs text-muted underline underline-offset-2 hover:text-fg">
            Reset to default
          </button>
        ) : null}
      </div>
    </SettingsGroup>
  );
}

function ThemeGroup() {
  const { theme, accent } = useSettings();
  return (
    <SettingsGroup title="Theme">
      <div className="flex min-h-14 items-center justify-between gap-4 py-2">
        <span className="text-sm font-medium">Mode</span>
        <Segmented
          label="Mode"
          value={theme}
          options={modes}
          className="w-56"
          onChange={(t) => {
            updateSettings({ theme: t });
            applyTheme(t);
          }}
        />
      </div>
      <div className="flex flex-col gap-3 py-3.5">
        <span id="settings-accent" className="text-sm font-medium">
          Accent
        </span>
        <div role="radiogroup" aria-labelledby="settings-accent" className="grid grid-cols-3 gap-2 wide:grid-cols-6">
          {ACCENTS.map((a) => (
            <AccentCard
              key={a}
              accent={a}
              checked={a === accent}
              onSelect={() => {
                updateSettings({ accent: a });
                applyAccent(a);
              }}
            />
          ))}
        </div>
      </div>
    </SettingsGroup>
  );
}

/**
 * One accent as a tiny piece of the app wearing it: the mark's dot, a live chip in --signal-text
 * on --signal-soft, and a count badge on a --signal fill. data-accent scopes the tokens to the card.
 */
function AccentCard({ accent, checked, onSelect }: { accent: Accent; checked: boolean; onSelect: () => void }) {
  const label = ACCENT_LABELS[accent];
  return (
    <label
      data-accent={accent}
      className={cx(
        "pressable relative flex cursor-pointer flex-col gap-2 rounded-md bg-surface-2 p-2.5 ring-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal",
        checked ? "ring-2 ring-signal" : "ring-line hover:ring-line-strong",
      )}
    >
      <input type="radio" name="accent" value={accent} checked={checked} onChange={onSelect} className="sr-only" />
      <span aria-hidden="true" className="flex items-center justify-between">
        <JarvisMark className="size-5 text-fg" />
        <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-signal px-1 font-mono text-[10px] leading-none font-semibold text-signal-fg tabular-nums">
          2
        </span>
      </span>
      <span aria-hidden="true" className="flex items-center gap-1 self-start rounded-sm bg-signal-soft px-1.5 py-0.5 text-[11px] leading-4 font-medium text-signal-text">
        <span className="size-1.5 rounded-full bg-signal" />
        Live
      </span>
      <span className="text-xs font-medium text-fg">{label}</span>
    </label>
  );
}

const darkThemes = EDITOR_THEMES.filter((t) => t.dark !== false).map((t) => ({ value: t.id, label: t.label }));
const lightThemes = EDITOR_THEMES.filter((t) => t.dark !== true).map((t) => ({ value: t.id, label: t.label }));

/**
 * The code editor's colour theme. Applies to open editors at once (CodeEditor swaps a
 * compartment); Auto uses the dark or light pick, following the app's mode.
 */
function EditorThemeGroup() {
  const { editorTheme, editorThemeDark, editorThemeLight } = useSettings();
  // A light or dark theme also switches the app to match (pickEditorTheme); Jarvis and Auto don't.
  const pick = (v: EditorThemeChoice) => pickEditorTheme(v);
  return (
    <SettingsGroup title="Code editor">
      <div className="flex flex-col gap-3 py-3.5">
        <span id="settings-editor-theme" className="text-sm font-medium">
          Color theme
        </span>
        <div role="radiogroup" aria-labelledby="settings-editor-theme" className="grid grid-cols-2 gap-2 sm:grid-cols-3 wide:grid-cols-4">
          <EditorThemeCard id="auto" label="Auto" swatch={[...autoSwatch(editorThemeDark), ...autoSwatch(editorThemeLight)]} checked={editorTheme === "auto"} onSelect={() => pick("auto")} />
          {EDITOR_THEMES.map((t) => (
            <EditorThemeCard key={t.id} id={t.id} label={t.label} swatch={[...t.swatch]} checked={editorTheme === t.id} onSelect={() => pick(t.id)} />
          ))}
        </div>
      </div>
      {editorTheme === "auto" ? (
        <>
          <div className="flex min-h-14 items-center justify-between gap-4 py-2">
            <span className="text-sm font-medium">In dark mode</span>
            <SelectPill label="Editor theme in dark mode" value={editorThemeDark} options={darkThemes} onChange={(v) => updateSettings({ editorThemeDark: v as EditorThemeId })} />
          </div>
          <div className="flex min-h-14 items-center justify-between gap-4 py-2">
            <span className="text-sm font-medium">In light mode</span>
            <SelectPill label="Editor theme in light mode" value={editorThemeLight} options={lightThemes} onChange={(v) => updateSettings({ editorThemeLight: v as EditorThemeId })} />
          </div>
        </>
      ) : null}
    </SettingsGroup>
  );
}

/** The first two swatch colours of a theme (ground and keyword), for the Auto card's split. */
function autoSwatch(id: EditorThemeId): string[] {
  const t = EDITOR_THEMES.find((x) => x.id === id) ?? EDITOR_THEMES[0];
  return [t.swatch[0], t.swatch[1]];
}

/** A theme as a strip of its colours: the ground with a few syntax bars on it. */
function EditorThemeCard({ id, label, swatch, checked, onSelect }: { id: string; label: string; swatch: string[]; checked: boolean; onSelect: () => void }) {
  const [bg, ...ink] = swatch;
  // Auto shows dark | light halves: [darkBg, darkInk, lightBg, lightInk].
  const split = id === "auto";
  return (
    <label
      className={cx(
        "pressable relative flex cursor-pointer flex-col gap-2 rounded-md bg-surface-2 p-2 ring-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal",
        checked ? "ring-2 ring-signal" : "ring-line hover:ring-line-strong",
      )}
    >
      <input type="radio" name="editor-theme" value={id} checked={checked} onChange={onSelect} className="sr-only" />
      {split ? (
        <span aria-hidden="true" className="flex h-10 overflow-hidden rounded-sm ring-1 ring-line">
          <ThemeStrip bg={swatch[0]!} ink={[swatch[1]!]} />
          <ThemeStrip bg={swatch[2]!} ink={[swatch[3]!]} />
        </span>
      ) : (
        <span aria-hidden="true" className="flex h-10 overflow-hidden rounded-sm ring-1 ring-line">
          <ThemeStrip bg={bg!} ink={ink} />
        </span>
      )}
      <span className="text-xs font-medium text-fg">{label}</span>
    </label>
  );
}

function ThemeStrip({ bg, ink }: { bg: string; ink: string[] }) {
  const widths = ["w-7", "w-5", "w-9"];
  return (
    <span className="flex flex-1 flex-col justify-center gap-1 px-2" style={{ background: bg }}>
      {[0, 1, 2].map((i) => (
        <span key={i} className="flex gap-1">
          <span className={cx("h-1 rounded-full", widths[i])} style={{ background: ink[i % ink.length] }} />
          <span className="h-1 w-3 rounded-full" style={{ background: ink[(i + 1) % ink.length] }} />
        </span>
      ))}
    </span>
  );
}
