import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  DEFAULT_LANDING_THEME,
  LANDING_THEME_STORAGE_KEY,
  readLandingTheme,
  setLandingTheme,
  subscribeLandingTheme,
  writeLandingTheme,
} from "@/lib/landing-theme";

describe("landing theme (independent from workspace theme)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.heroTheme;
  });

  it("defaults to dark and only accepts dark or light from storage", () => {
    expect(readLandingTheme()).toBe(DEFAULT_LANDING_THEME);
    window.localStorage.setItem(LANDING_THEME_STORAGE_KEY, "light");
    expect(readLandingTheme()).toBe("light");
    // Corrupt or foreign values fall back to the dark default.
    window.localStorage.setItem(LANDING_THEME_STORAGE_KEY, "purple");
    expect(readLandingTheme()).toBe(DEFAULT_LANDING_THEME);
  });

  it("writes only to its own storage key", () => {
    writeLandingTheme("light");
    expect(window.localStorage.getItem(LANDING_THEME_STORAGE_KEY)).toBe("light");
    // The workspace settings key must remain untouched.
    expect(window.localStorage.getItem("dpriv.settings.v1")).toBeNull();
  });

  it("applies to <html data-hero-theme>, never to data-theme", () => {
    setLandingTheme("light");
    expect(document.documentElement.dataset.heroTheme).toBe("light");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("notifies subscribers on change", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLandingTheme(listener);
    setLandingTheme("light");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    setLandingTheme("dark");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
