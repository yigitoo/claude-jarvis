import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { AboutSection } from "./AboutSection";
import { AppearanceSection } from "./AppearanceSection";
import { ComputerSection } from "./ComputerSection";
import { DevicesSection } from "./DevicesSection";
import { VoiceSection } from "./VoiceSection";

export function SettingsScreen() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Settings" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="safe-bottom mx-auto flex w-full max-w-2xl flex-col gap-7 px-4 pt-2 pb-8 wide:px-6">
          <ComputerSection />
          <DevicesSection />
          <VoiceSection />
          <AppearanceSection />
          <AboutSection />
        </div>
      </div>
    </div>
  );
}
