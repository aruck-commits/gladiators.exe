/**
 * Landing-page theme, stored independently from the workspace theme.
 *
 * The public hero and the inside workspace are deliberately separate: the
 * hero toggle writes here (and to <html data-hero-theme>), while the
 * workspace Appearance setting writes the settings service (and
 * <html data-theme>). The two never sync automatically.
 */

export type LandingTheme = "dark" | "light";

export const LANDING_THEME_STORAGE_KEY = "dpriv.landing-theme.v1";
export const DEFAULT_LANDING_THEME: LandingTheme = "dark";

export function readLandingTheme(): LandingTheme {
  try {
    if (typeof window === "undefined" || !window.localStorage) return DEFAULT_LANDING_THEME;
    const raw = window.localStorage.getItem(LANDING_THEME_STORAGE_KEY);
    return raw === "light" ? "light" : DEFAULT_LANDING_THEME;
  } catch {
    return DEFAULT_LANDING_THEME;
  }
}

export function writeLandingTheme(theme: LandingTheme): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(LANDING_THEME_STORAGE_KEY, theme);
    }
  } catch {
    // Persistence is best-effort; the toggle still applies for this session.
  }
}

/** Push the resolved landing theme onto <html data-hero-theme>. */
export function applyLandingTheme(theme: LandingTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.heroTheme = theme;
}

const listeners = new Set<() => void>();

export function subscribeLandingTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setLandingTheme(theme: LandingTheme): LandingTheme {
  writeLandingTheme(theme);
  applyLandingTheme(theme);
  listeners.forEach((listener) => listener());
  return theme;
}
