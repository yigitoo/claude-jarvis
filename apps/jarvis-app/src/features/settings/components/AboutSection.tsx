import { PROTOCOL_VERSION } from "@superskill/protocol";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";

export function AboutSection() {
  return (
    <SettingsGroup title="About">
      <SettingsRow label="App">
        <span className="font-mono tabular-nums">{__APP_VERSION__}</span>
      </SettingsRow>
      <SettingsRow label="Protocol">
        <span className="font-mono tabular-nums">v{PROTOCOL_VERSION}</span>
      </SettingsRow>
      <SettingsRow label="Source">
        <a href="https://github.com/yigitoo/claude-jarvis" target="_blank" rel="noopener noreferrer" className="underline decoration-subtle underline-offset-2 hover:decoration-fg">
          github.com/yigitoo/claude-jarvis
        </a>
      </SettingsRow>
      <p className="py-3 text-sm text-muted">
        Jarvis talks only to your computer, over your own Tailscale network. Voice dictation uses your browser's speech service, which may process audio in the cloud.
      </p>
    </SettingsGroup>
  );
}
