import type { DprivSettings } from "./settings-types";

/**
 * Build-time application constants. The version mirrors package.json and is
 * kept here because reading package.json from client bundles is brittle; keep
 * the two values in sync (checked by a unit test).
 */
export const DPRIV_APP_NAME = "DPRIV";
export const DPRIV_APP_VERSION = "0.1.0";
export const DPRIV_APP_TAGLINE = "Private documents, done right.";

export function createDefaultSettings(): DprivSettings {
  return {
    schemaVersion: 1,
    theme: "dark",
    density: "compact",
    reduceMotion: "system",
    documentsDefaultView: "list",
    defaultLandingPage: "overview",
    redactionDefaultLabel: "",
    confirmBeforeRedact: true,
    shareDefaults: {
      expiry: "7d",
      permission: "viewer",
      requirePassword: false,
      restrictEmails: false,
      allowDownloads: false,
      watermark: true,
    },
    vaultAutoLockMinutes: 15,
  };
}

export const DEFAULT_SETTINGS: DprivSettings = createDefaultSettings();
