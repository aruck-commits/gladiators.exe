/**
 * Typed user preferences for the DPRIV workspace.
 *
 * Settings never contain passwords, vault keys, recovery data or document
 * content — only UI and behaviour preferences, persisted in localStorage.
 */

export const SETTINGS_SCHEMA_VERSION = 1 as const;

/** Versioned storage key; bump together with SETTINGS_SCHEMA_VERSION. */
export const SETTINGS_STORAGE_KEY = "dpriv.settings.v1";

export type ThemePreference = "dark" | "light" | "system";
export type DensityPreference = "compact" | "comfortable";
export type ReduceMotionPreference = "system" | "on" | "off";
export type DocumentViewPreference = "list" | "grid";
export type LandingPagePreference = "overview" | "documents";
export type VaultAutoLockMinutes = 5 | 15 | 30;

export type ShareExpiryPreference = "24h" | "7d" | "30d" | "never";
export type SharePermissionPreference = "viewer" | "commenter" | "editor" | "downloader";

export interface ShareDefaultPreferences {
  expiry: ShareExpiryPreference;
  permission: SharePermissionPreference;
  requirePassword: boolean;
  /** Remembered only; the current Share dialog does not implement recipient restriction yet. */
  restrictEmails: boolean;
  /** Remembered only; the current Share dialog has no dedicated download switch yet. */
  allowDownloads: boolean;
  watermark: boolean;
}

export interface DprivSettings {
  schemaVersion: typeof SETTINGS_SCHEMA_VERSION;
  theme: ThemePreference;
  density: DensityPreference;
  reduceMotion: ReduceMotionPreference;
  documentsDefaultView: DocumentViewPreference;
  defaultLandingPage: LandingPagePreference;
  /** Default replacement label used when redacting findings. */
  redactionDefaultLabel: string;
  confirmBeforeRedact: boolean;
  shareDefaults: ShareDefaultPreferences;
  vaultAutoLockMinutes: VaultAutoLockMinutes;
}

export type SettingsPatch = Partial<Omit<DprivSettings, "schemaVersion" | "shareDefaults">> & {
  shareDefaults?: Partial<ShareDefaultPreferences>;
};

export interface SettingsPatchResult {
  settings: DprivSettings;
  /** True when at least one key in the patch was invalid and dropped. */
  rejected: string[];
}

/** Minimal storage surface so the service can degrade gracefully without localStorage. */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
