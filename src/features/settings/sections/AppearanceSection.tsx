"use client";

import {
  SettingsNotice,
  SettingsSection,
  SettingsSelect,
} from "../components";
import { useSettings } from "../useSettings";
import { getSettingsService } from "@/lib/settings/settings-service";

/**
 * Live theme, density and reduced-motion preferences. Every change is
 * persisted and applied immediately through SettingsThemeProvider.
 */
export function AppearanceSection() {
  const settings = useSettings();

  return (
    <SettingsSection
      id="appearance"
      title="Appearance"
      description="Applied instantly across the whole workspace, including the landing page."
    >
      <SettingsSelect
        label="Theme"
        description="Dark is the default studio theme; Light uses the archived cream palette."
        value={settings.theme}
        onChange={(value) => getSettingsService().set({ theme: value as "dark" | "light" | "system" })}
        options={[
          { value: "dark", label: "Dark (midnight)" },
          { value: "light", label: "Light (cream)" },
          { value: "system", label: "Match system" },
        ]}
      />
      <SettingsSelect
        label="Density"
        description="Comfortable slightly increases base text size and section spacing."
        value={settings.density}
        onChange={(value) => getSettingsService().set({ density: value as "compact" | "comfortable" })}
        options={[
          { value: "compact", label: "Compact" },
          { value: "comfortable", label: "Comfortable" },
        ]}
      />
      <SettingsSelect
        label="Reduce motion"
        description="On disables transitions and page-entry animations app-wide."
        value={settings.reduceMotion}
        onChange={(value) => getSettingsService().set({ reduceMotion: value as "system" | "on" | "off" })}
        options={[
          { value: "system", label: "Match system" },
          { value: "on", label: "Always reduced" },
          { value: "off", label: "Full motion" },
        ]}
      />
      <div className="px-4 py-3">
        <SettingsNotice tone="info">
          Preferences are stored locally in this browser only and never leave the device.
        </SettingsNotice>
      </div>
    </SettingsSection>
  );
}
