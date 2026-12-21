"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { getSettingsService } from "./settings-service";
import { DEFAULT_SETTINGS } from "./settings-defaults";
import type { DprivSettings } from "./settings-types";

export type ResolvedTheme = "dark" | "light";
export type ResolvedReduceMotion = "on" | "off";

export function resolveTheme(
  preference: DprivSettings["theme"],
  systemPrefersDark: boolean
): ResolvedTheme {
  if (preference === "light") return "light";
  if (preference === "dark") return "dark";
  return systemPrefersDark ? "dark" : "light";
}

export function resolveReduceMotion(
  preference: DprivSettings["reduceMotion"],
  systemPrefersReducedMotion: boolean
): ResolvedReduceMotion {
  if (preference === "on") return "on";
  if (preference === "off") return "off";
  return systemPrefersReducedMotion ? "on" : "off";
}

function readMedia(query: string): boolean {
  try {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      return window.matchMedia(query).matches;
    }
  } catch {
    /* matchMedia unavailable: treat as no system preference. */
  }
  return false;
}

export function systemPrefersDark(): boolean {
  return readMedia("(prefers-color-scheme: dark)");
}

export function systemPrefersReducedMotion(): boolean {
  return readMedia("(prefers-reduced-motion: reduce)");
}

function watchMedia(query: string, notify: () => void): () => void {
  try {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
    const media = window.matchMedia(query);
    const listener = () => notify();
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  } catch {
    return () => {};
  }
}

const settingsService = getSettingsService();

function subscribeSettings(notify: () => void): () => void {
  return settingsService.subscribe(notify);
}

function getSettingsSnapshot(): DprivSettings {
  return settingsService.get();
}

function subscribeDark(notify: () => void): () => void {
  return watchMedia("(prefers-color-scheme: dark)", notify);
}

function getDarkSnapshot(): boolean {
  return systemPrefersDark();
}

function subscribeReducedMotion(notify: () => void): () => void {
  return watchMedia("(prefers-reduced-motion: reduce)", notify);
}

function getReducedMotionSnapshot(): boolean {
  return systemPrefersReducedMotion();
}

/** Push resolved settings onto the document root. Exported for direct reuse/tests. */
export function applySettingsToDocument(
  settings: DprivSettings,
  dark: boolean,
  reducedMotion: boolean
): void {
  const root = document.documentElement;
  root.dataset.theme = resolveTheme(settings.theme, dark);
  root.dataset.density = settings.density;
  root.dataset.reduceMotion = resolveReduceMotion(settings.reduceMotion, reducedMotion);
}

/**
 * Client provider that keeps <html data-theme / data-density / data-reduce-motion>
 * in sync with the persisted settings, resolving "system" against media queries
 * with live listeners. The inline script in layout.tsx already set the theme
 * before first paint; this provider keeps it correct after that.
 */
export function SettingsThemeProvider({ children }: { children: ReactNode }) {
  const settings = useSyncExternalStore(subscribeSettings, getSettingsSnapshot, () => DEFAULT_SETTINGS);
  const dark = useSyncExternalStore(subscribeDark, getDarkSnapshot, () => false);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);

  useEffect(() => {
    applySettingsToDocument(settings, dark, reducedMotion);
  }, [dark, reducedMotion, settings]);

  return <>{children}</>;
}
