import { createDefaultSettings, DEFAULT_SETTINGS } from "./settings-defaults";
import {
  SETTINGS_SCHEMA_VERSION,
  type DprivSettings,
  type SettingsPatch,
  type SettingsPatchResult,
} from "./settings-types";

export const MAX_REDACTION_LABEL_LENGTH = 200;

const AUTO_LOCK_MINUTES: readonly number[] = [5, 15, 30];

const THEMES: readonly string[] = ["dark", "light", "system"];
const DENSITIES: readonly string[] = ["compact", "comfortable"];
const REDUCE_MOTION: readonly string[] = ["system", "on", "off"];
const DOCUMENT_VIEWS: readonly string[] = ["list", "grid"];
const LANDING_PAGES: readonly string[] = ["overview", "documents"];
const SHARE_EXPIRIES: readonly string[] = ["24h", "7d", "30d", "never"];
const SHARE_PERMISSIONS: readonly string[] = ["viewer", "commenter", "editor", "downloader"];
const SHARE_BOOLEANS = ["requirePassword", "restrictEmails", "allowDownloads", "watermark"] as const;

export interface ParsedStoredSettings {
  /** Fully validated settings, or null when the stored payload is unusable. */
  settings: DprivSettings | null;
  /** Keys that were present but invalid (or unknown) and were dropped. */
  rejected: string[];
}

function isValidEnum(value: unknown, options: readonly string[]): boolean {
  return typeof value === "string" && options.includes(value);
}

/**
 * Validate a parsed (or arbitrary) stored settings payload. Unknown or
 * wrongly-typed values never crash the app: each field falls back to its
 * default and is reported in `rejected`. A corrupt or future-version payload
 * yields `null` so the caller falls back to full defaults.
 */
export function parseStoredSettings(raw: unknown): ParsedStoredSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { settings: null, rejected: [] };
  }
  const record = raw as Record<string, unknown>;
  if (record.schemaVersion !== SETTINGS_SCHEMA_VERSION) {
    // Missing or future version marker: not trusted, use defaults.
    return { settings: null, rejected: [] };
  }

  const rejected: string[] = [];
  const settings = createDefaultSettings();

  if (isValidEnum(record.theme, THEMES)) {
    settings.theme = record.theme as DprivSettings["theme"];
  } else if (record.theme !== undefined) {
    rejected.push("theme");
  }

  if (isValidEnum(record.density, DENSITIES)) {
    settings.density = record.density as DprivSettings["density"];
  } else if (record.density !== undefined) {
    rejected.push("density");
  }

  if (isValidEnum(record.reduceMotion, REDUCE_MOTION)) {
    settings.reduceMotion = record.reduceMotion as DprivSettings["reduceMotion"];
  } else if (record.reduceMotion !== undefined) {
    rejected.push("reduceMotion");
  }

  if (isValidEnum(record.documentsDefaultView, DOCUMENT_VIEWS)) {
    settings.documentsDefaultView = record.documentsDefaultView as DprivSettings["documentsDefaultView"];
  } else if (record.documentsDefaultView !== undefined) {
    rejected.push("documentsDefaultView");
  }

  if (isValidEnum(record.defaultLandingPage, LANDING_PAGES)) {
    settings.defaultLandingPage = record.defaultLandingPage as DprivSettings["defaultLandingPage"];
  } else if (record.defaultLandingPage !== undefined) {
    rejected.push("defaultLandingPage");
  }

  if (typeof record.redactionDefaultLabel === "string") {
    settings.redactionDefaultLabel = record.redactionDefaultLabel.trim().slice(0, MAX_REDACTION_LABEL_LENGTH);
  } else if (record.redactionDefaultLabel !== undefined) {
    rejected.push("redactionDefaultLabel");
  }

  if (typeof record.confirmBeforeRedact === "boolean") {
    settings.confirmBeforeRedact = record.confirmBeforeRedact;
  } else if (record.confirmBeforeRedact !== undefined) {
    rejected.push("confirmBeforeRedact");
  }

  if (typeof record.vaultAutoLockMinutes === "number" && AUTO_LOCK_MINUTES.includes(record.vaultAutoLockMinutes)) {
    settings.vaultAutoLockMinutes = record.vaultAutoLockMinutes as DprivSettings["vaultAutoLockMinutes"];
  } else if (record.vaultAutoLockMinutes !== undefined) {
    rejected.push("vaultAutoLockMinutes");
  }

  const share = record.shareDefaults;
  if (share !== undefined) {
    if (share && typeof share === "object" && !Array.isArray(share)) {
      const shareRecord = share as Record<string, unknown>;
      if (isValidEnum(shareRecord.expiry, SHARE_EXPIRIES)) {
        settings.shareDefaults.expiry = shareRecord.expiry as DprivSettings["shareDefaults"]["expiry"];
      } else if (shareRecord.expiry !== undefined) {
        rejected.push("shareDefaults.expiry");
      }
      if (isValidEnum(shareRecord.permission, SHARE_PERMISSIONS)) {
        settings.shareDefaults.permission = shareRecord.permission as DprivSettings["shareDefaults"]["permission"];
      } else if (shareRecord.permission !== undefined) {
        rejected.push("shareDefaults.permission");
      }
      for (const booleanKey of SHARE_BOOLEANS) {
        if (typeof shareRecord[booleanKey] === "boolean") {
          settings.shareDefaults[booleanKey] = shareRecord[booleanKey];
        } else if (shareRecord[booleanKey] !== undefined) {
          rejected.push(`shareDefaults.${booleanKey}`);
        }
      }
    } else {
      rejected.push("shareDefaults");
    }
  }

  return { settings, rejected };
}

function sharePatchValue(patch: SettingsPatch, key: string): unknown {
  const sharePatch = patch.shareDefaults;
  if (!sharePatch || typeof sharePatch !== "object" || !(key in sharePatch)) return undefined;
  return (sharePatch as Record<string, unknown>)[key];
}

/**
 * Merge a partial patch into the current settings. Valid keys are applied;
 * every invalid or unknown key is dropped (the current value is kept) and
 * reported, so a single bad value can never corrupt the stored schema.
 */
export function applySettingsPatch(current: DprivSettings, patch: SettingsPatch): SettingsPatchResult {
  const rejected: string[] = [];
  const settings: DprivSettings = {
    ...current,
    shareDefaults: { ...current.shareDefaults },
  };

  if (patch.theme !== undefined) {
    if (isValidEnum(patch.theme, THEMES)) settings.theme = patch.theme;
    else rejected.push("theme");
  }
  if (patch.density !== undefined) {
    if (isValidEnum(patch.density, DENSITIES)) settings.density = patch.density;
    else rejected.push("density");
  }
  if (patch.reduceMotion !== undefined) {
    if (isValidEnum(patch.reduceMotion, REDUCE_MOTION)) settings.reduceMotion = patch.reduceMotion;
    else rejected.push("reduceMotion");
  }
  if (patch.documentsDefaultView !== undefined) {
    if (isValidEnum(patch.documentsDefaultView, DOCUMENT_VIEWS)) settings.documentsDefaultView = patch.documentsDefaultView;
    else rejected.push("documentsDefaultView");
  }
  if (patch.defaultLandingPage !== undefined) {
    if (isValidEnum(patch.defaultLandingPage, LANDING_PAGES)) settings.defaultLandingPage = patch.defaultLandingPage;
    else rejected.push("defaultLandingPage");
  }
  if (patch.redactionDefaultLabel !== undefined) {
    if (typeof patch.redactionDefaultLabel === "string") {
      settings.redactionDefaultLabel = patch.redactionDefaultLabel.trim().slice(0, MAX_REDACTION_LABEL_LENGTH);
    } else {
      rejected.push("redactionDefaultLabel");
    }
  }
  if (patch.confirmBeforeRedact !== undefined) {
    if (typeof patch.confirmBeforeRedact === "boolean") settings.confirmBeforeRedact = patch.confirmBeforeRedact;
    else rejected.push("confirmBeforeRedact");
  }
  if (patch.vaultAutoLockMinutes !== undefined) {
    if (typeof patch.vaultAutoLockMinutes === "number" && AUTO_LOCK_MINUTES.includes(patch.vaultAutoLockMinutes)) {
      settings.vaultAutoLockMinutes = patch.vaultAutoLockMinutes;
    } else {
      rejected.push("vaultAutoLockMinutes");
    }
  }

  const sharePatch = patch.shareDefaults;
  if (sharePatch !== undefined) {
    if (sharePatch && typeof sharePatch === "object" && !Array.isArray(sharePatch)) {
      const expiry = sharePatchValue(patch, "expiry");
      if (isValidEnum(expiry, SHARE_EXPIRIES)) {
        settings.shareDefaults.expiry = expiry as DprivSettings["shareDefaults"]["expiry"];
      } else if (expiry !== undefined) {
        rejected.push("shareDefaults.expiry");
      }
      const permission = sharePatchValue(patch, "permission");
      if (isValidEnum(permission, SHARE_PERMISSIONS)) {
        settings.shareDefaults.permission = permission as DprivSettings["shareDefaults"]["permission"];
      } else if (permission !== undefined) {
        rejected.push("shareDefaults.permission");
      }
      for (const booleanKey of SHARE_BOOLEANS) {
        const value = sharePatchValue(patch, booleanKey);
        if (typeof value === "boolean") {
          settings.shareDefaults[booleanKey] = value;
        } else if (value !== undefined) {
          rejected.push(`shareDefaults.${booleanKey}`);
        }
      }
    } else {
      rejected.push("shareDefaults");
    }
  }

  const knownKeys = new Set(Object.keys(current));
  for (const key of Object.keys(patch)) {
    if (!knownKeys.has(key)) rejected.push(key);
  }

  return { settings, rejected: [...new Set(rejected)] };
}

export function serializeSettings(settings: DprivSettings): string {
  return JSON.stringify(settings);
}

export { DEFAULT_SETTINGS };
