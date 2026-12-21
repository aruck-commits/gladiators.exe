export { getSettingsService, SettingsService } from "./settings-service";
export {
  DEFAULT_SETTINGS,
  createDefaultSettings,
  DPRIV_APP_NAME,
  DPRIV_APP_TAGLINE,
  DPRIV_APP_VERSION,
} from "./settings-defaults";
export { parseStoredSettings, applySettingsPatch, serializeSettings, MAX_REDACTION_LABEL_LENGTH } from "./settings-validation";
export {
  SETTINGS_SCHEMA_VERSION,
  SETTINGS_STORAGE_KEY,
} from "./settings-types";
export type {
  DprivSettings,
  DensityPreference,
  DocumentViewPreference,
  LandingPagePreference,
  ReduceMotionPreference,
  SettingsPatch,
  SettingsPatchResult,
  SettingsStorage,
  ShareDefaultPreferences,
  ShareExpiryPreference,
  SharePermissionPreference,
  ThemePreference,
  VaultAutoLockMinutes,
} from "./settings-types";
export {
  applySettingsToDocument,
  resolveReduceMotion,
  resolveTheme,
  SettingsThemeProvider,
  systemPrefersDark,
  systemPrefersReducedMotion,
} from "./theme";
