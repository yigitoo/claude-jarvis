import { cx } from "../../../shared/lib/cx";
import { JarvisMark } from "../../../shared/ui/JarvisMark";
import { Segmented } from "../../../shared/ui/Segmented";
import { ACCENTS, applyAccent, applyTheme, updateSettings, useSettings, type Accent, type Theme } from "../store";
import { SettingsGroup } from "./SettingsGroup";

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

/** Theme: light/dark/system plus the accent colour. Both apply the moment they're picked. */
export function AppearanceSection() {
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
