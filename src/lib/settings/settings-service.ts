import { createDefaultSettings, DEFAULT_SETTINGS } from "./settings-defaults";
import { applySettingsPatch, parseStoredSettings, serializeSettings } from "./settings-validation";
import {
  SETTINGS_STORAGE_KEY,
  type DprivSettings,
  type SettingsPatch,
  type SettingsPatchResult,
  type SettingsStorage,
} from "./settings-types";

/**
 * Local preference store. Settings are kept in localStorage under a versioned
 * key and never contain passwords, keys, recovery data or document content.
 * All persistence failures degrade to in-memory defaults — never a crash.
 */
export class SettingsService {
  private cached: DprivSettings | null = null;
  private readonly listeners = new Set<() => void>();
  private lastRejected: string[] = [];
  private storageProblem: string | null = null;

  constructor(private readonly storage: SettingsStorage | null) {}

  /** Read persisted settings once; corrupt or unusable data resets to defaults. */
  load(): DprivSettings {
    if (this.cached) return this.cached;
    this.storageProblem = null;
    if (!this.storage) {
      this.storageProblem = "Local storage is unavailable in this browser context; preferences last only for this session.";
      this.cached = DEFAULT_SETTINGS;
      return this.cached;
    }
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(SETTINGS_STORAGE_KEY);
    } catch {
      this.storageProblem = "Local storage could not be read; preferences last only for this session.";
      this.cached = DEFAULT_SETTINGS;
      return this.cached;
    }
    if (raw === null) {
      this.cached = DEFAULT_SETTINGS;
      return this.cached;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    const { settings, rejected } = parseStoredSettings(parsed);
    if (!settings) {
      // Corrupt or future-version payload: fall back to defaults and repair
      // the stored copy so the same corrupt value is not re-read forever.
      this.cached = DEFAULT_SETTINGS;
      this.lastRejected = ["schemaVersion"];
      this.persist(this.cached);
      return this.cached;
    }
    this.cached = settings;
    this.lastRejected = rejected;
    return this.cached;
  }

  get(): DprivSettings {
    return this.load();
  }

  /** True when persistence is degraded (unavailable storage or a write failure). */
  get degraded(): boolean {
    this.load();
    return this.storageProblem !== null;
  }

  get degradationReason(): string | null {
    this.load();
    return this.storageProblem;
  }

  /** Keys dropped by the last load or set because of invalid values. */
  get rejectedKeys(): readonly string[] {
    this.load();
    return this.lastRejected;
  }

  set(patch: SettingsPatch): SettingsPatchResult {
    const result = applySettingsPatch(this.get(), patch);
    this.lastRejected = result.rejected;
    const before = serializeSettings(this.cached ?? createDefaultSettings());
    const after = serializeSettings(result.settings);
    this.cached = result.settings;
    if (before !== after) {
      this.persist(result.settings);
      this.notify();
    }
    return result;
  }

  reset(): DprivSettings {
    this.cached = DEFAULT_SETTINGS;
    this.lastRejected = [];
    this.persist(DEFAULT_SETTINGS);
    this.notify();
    return this.cached;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private persist(settings: DprivSettings): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(SETTINGS_STORAGE_KEY, serializeSettings(settings));
    } catch {
      this.storageProblem = "Local storage could not be saved; preferences last only for this session.";
    }
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener());
  }
}

let browserSingleton: SettingsService | null = null;

/** Shared client singleton so any surface (Settings, ShareDialog, AppShell, the hero theme toggle) reads the same preferences. */
export function getSettingsService(): SettingsService {
  browserSingleton ??= createSettingsServiceForBrowser();
  return browserSingleton;
}

function createSettingsServiceForBrowser(): SettingsService {
  let storage: SettingsStorage | null = null;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      storage = window.localStorage;
    }
  } catch {
    storage = null;
  }
  return new SettingsService(storage);
}
