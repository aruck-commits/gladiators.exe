"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import {
  DEFAULT_LANDING_THEME,
  applyLandingTheme,
  readLandingTheme,
  setLandingTheme,
  subscribeLandingTheme,
  type LandingTheme,
} from "@/lib/landing-theme";

/**
 * Public-landing theme toggle. Writes ONLY the landing preference
 * (<html data-hero-theme> + dpriv.landing-theme.v1) — the workspace theme in
 * Settings → Appearance is a completely independent control and is never
 * touched from here.
 */
export function HeroThemeToggle() {
  const theme = useSyncExternalStore<LandingTheme>(
    subscribeLandingTheme,
    readLandingTheme,
    () => DEFAULT_LANDING_THEME
  );

  const isDark = theme === "dark";

  const toggle = () => {
    setLandingTheme(isDark ? "light" : "dark");
  };

  // Keep the DOM attribute correct after hydration (SSR HTML has none).
  useEffect(() => {
    applyLandingTheme(theme);
  }, [theme]);

  return (
    <button
      type="button"
      onClick={toggle}
      className="hero-theme-toggle"
      aria-label={isDark ? "Switch the landing page to light theme" : "Switch the landing page to dark theme"}
      title={`Landing theme only — ${isDark ? "switch to light" : "switch to dark"} (workspace theme is set in Settings)`}
    >
      {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </button>
  );
}
