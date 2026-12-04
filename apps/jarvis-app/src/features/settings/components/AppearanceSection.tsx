import { Segmented } from "../../../shared/ui/Segmented";
import { applyTheme, updateSettings, useSettings, type Theme } from "../store";
import { SettingsGroup } from "./SettingsGroup";

const themes: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function AppearanceSection() {
  const { theme } = useSettings();
  return (
    <SettingsGroup title="Appearance">
      <div className="flex min-h-14 items-center justify-between gap-4 py-2">
        <span className="text-sm font-medium">Theme</span>
        <Segmented
          label="Theme"
          value={theme}
          options={themes}
          className="w-56"
          onChange={(t) => {
            updateSettings({ theme: t });
            applyTheme(t);
          }}
        />
      </div>
    </SettingsGroup>
  );
}
