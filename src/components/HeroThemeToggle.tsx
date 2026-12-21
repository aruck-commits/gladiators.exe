"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { getSettingsService, DEFAULT_SETTINGS, type DprivSettings } from "@/lib/settings";
import {
  applySettingsToDocument,
  resolveReduceMotion,
  resolveTheme,
  systemPrefersDark,
  systemPrefersReducedMotion,
} from "@/lib/settings/theme";

const service = getSettingsService();

function subscribeSettings(notify: () => void): () => void {
  return service.subscribe(notify);
}

function getSettingsSnapshot(): DprivSettings {
  return service.get();
}

/**
 * Public-landing theme toggle. Shares the same persisted preference store as
 * the workspace settings, so switching here carries into the app and vice
 * versa. "System" resolves live against the OS colour-scheme media query.
 */
export function HeroThemeToggle() {
  const settings = useSyncExternalStore(
    subscribeSettings,
    getSettingsSnapshot,
    () => DEFAULT_SETTINGS
  );
  const dark = useSyncExternalStore(systemPrefersDarkSubscribe, systemPrefersDark, () => false);

  const resolved = resolveTheme(settings.theme, dark);
  const isDark = resolved === "dark";

  const toggle = () => {
    service.set({ theme: isDark ? "light" : "dark" });
    // Landing renders no SettingsThemeProvider, so push the resolved
    // attributes directly; the persisted preference already updated.
    applySettingsToDocument(
      service.get(),
      dark,
      resolveReduceMotion(
        service.get().reduceMotion,
        systemPrefersReducedMotion()
      ) === "on"
    );
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className="hero-theme-toggle"
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
    >
      {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </button>
  );
}

function systemPrefersDarkSubscribe(notify: () => void): () => void {
  try {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return () => {};
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", notify);
    return () => media.removeEventListener("change", notify);
  } catch {
    return () => {};
  }
}
