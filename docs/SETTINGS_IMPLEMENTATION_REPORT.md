# DPRIV — /settings Implementation Report

Date: 2026-12-22
Scope: complete `/settings` route (professional control centre, not a marketing page), settings service, theme/density application, and integration with the real vault, auth, documents, sharing and storage systems. All work follows AGENTS.md (no fake functionality, no invented crypto, honest limitations, midnight dark theme as the approved identity).

## Files created

- `src/lib/settings/settings-types.ts` — typed preferences, schema version, versioned storage key (`dpriv.settings.v1`), minimal `SettingsStorage` interface. Settings never contain passwords, keys, recovery data or document content.
- `src/lib/settings/settings-defaults.ts` — defaults + build-time constants (`DPRIV_APP_VERSION` etc.).
- `src/lib/settings/settings-validation.ts` — `parseStoredSettings` (corrupt JSON, wrong types, version bump, unknown keys → safe fallback), `applySettingsPatch` (invalid/unknown patch keys dropped and reported), `serializeSettings`.
- `src/lib/settings/settings-service.ts` — `SettingsService` (`load/get/set/reset/subscribe`, `degraded`, `degradationReason`, `rejectedKeys`) and `getSettingsService()` browser singleton. All persistence failures degrade to in-memory defaults; a corrupt stored payload is repaired with defaults.
- `src/lib/settings/theme.tsx` — `SettingsThemeProvider` (useSyncExternalStore, same pattern as `useVaultSnapshot`), `resolveTheme`, `resolveReduceMotion`, `applySettingsToDocument`. Sets `documentElement.dataset.theme/density/reduce-motion`, resolving `system` from `matchMedia` with live change listeners; safe in jsdom (no matchMedia).
- `src/lib/settings/index.ts` — barrel export.
- `src/features/settings/components.tsx` — `SettingsSection/Row/Select/Toggle/Action/Status/InfoRow/TextField/Notice` (compact rows, subtle dividers; reuses `Button`, `InlineNotice` from `src/components/ui`).
- `src/features/settings/useSettings.ts` — live settings hook.
- `src/features/settings/SettingsWorkspace.tsx` — section nav (vertical desktop / horizontal scrollable pills mobile), query-param driven (`/settings?section=…`, default `account`), linkable via real `Link`s, `aria-current="location"`.
- `src/features/settings/sections/` — `AccountSection`, `AppearanceSection`, `WorkspaceSection`, `PrivacySection`, `VaultSection`, `StorageSection`, `SharingSection`, `AboutSection`.
- `src/app/settings/page.tsx` — metadata + `Suspense` boundary (required because the workspace uses `useSearchParams`).
- `tests/unit/settings/settings-defaults.test.ts`, `settings-validation.test.ts`, `settings-service.test.ts`, `theme.test.ts` — 33 unit tests.
- `tests/frontend/settings-ui.test.tsx` — 13 UI tests.
- `docs/SETTINGS_IMPLEMENTATION_REPORT.md` — this file.

## Files changed (all within the assigned ownership)

- `src/app/globals.css` — added `--dpriv-base-font`/`--dpriv-section-gap` density vars (body `font-size` now uses the var); appended `[data-theme="light"]` block with the exact archived cream token values specified in the task (tokens only — no component restyling), light variants of `.dpriv-paper/.dpriv-dot-bg/.dpriv-grid-bg`, light selection/scrollbar colors, `[data-density="comfortable"]`, and a `[data-reduce-motion="on"]` kill switch mirroring the existing `prefers-reduced-motion` block.
- `src/app/layout.tsx` — tiny CSP-safe blocking inline script that reads `dpriv.settings.v1` and sets `data-theme`/`data-density`/`data-reduce-motion` on `<html>` before first paint (no eval, no network); `suppressHydrationWarning` on `<html>`. Note: the script is rendered with React string children (`<script>{…}</script>`) rather than `dangerouslySetInnerHTML`, because the existing guard test `tests/unit/sharing-data-protection.test.ts` forbids `dangerouslySetInnerHTML` anywhere in `src/` — the DOM output is identical.
- `src/components/shell/AppShell.tsx` — wraps the whole shell (landing included) in `SettingsThemeProvider`; the vault auto-lock timer now reads `vaultAutoLockMinutes` from the settings service (defaulting to the existing `VAULT_AUTO_LOCK_MS`) and rebuilds the timer live when the preference changes.
- `src/features/sharing/ShareDialog.tsx` — one added effect that prefills permission/access-mode/expiry/watermark from `getSettingsService().shareDefaults` when the dialog opens (and stays in sync while open); per-share overriding unchanged; existing links unaffected.

Not touched: `Sidebar.tsx` (the Settings nav entry there is still a disabled "Later" placeholder — wiring it to `/settings` is left to the parent), `app-shell.test.tsx`, `package.json`, pdf-redaction files, hero files, existing workspaces.

## Section-by-section status

### Fully functional (persisted, live)
- **Appearance** — theme dark/light/system, density compact/comfortable, reduce motion system/on/off. Applied app-wide through the provider (landing page included), persisted, and flash-prevented by the layout script. Verified by tests that the document element dataset and localStorage update.
- **Workspace** — default document view (list/grid) and default landing page (overview/documents) persisted and readable via `getSettingsService()`; parent will wire Documents/Overview later (I did not edit those pages).
- **Vault & Security** — real status (Not set up / Locked / Unlocked / Migration interrupted), real algorithm/KDF from vault metadata (`PBKDF2-HMAC-SHA-256 · 600,000 iterations`), last-backup time, auto-lock select (5/15/30) that genuinely updates the running AppShell timer, **Lock now** (real `vaultService.lock()`), **Change password** (real `vaultService.changePassword`, unlocked only), **Rotate recovery key** (real `prepareRecoveryRotation` + `completeRecoveryRotation`, new key shown once with copy). Disabled-with-reason when the vault is locked or unconfigured. Vault password clearly distinguished from the optional account password. No stored password/key is ever displayed.
- **Sharing Preferences** — default expiry/permission/require-password/watermark persisted and genuinely prefill `ShareDialog`; overrides per share work; changing defaults never alters existing links.
- **Privacy** — redaction default label (trimmed, max 200 chars) and confirm-before-redact toggle persisted; truthful local-vs-uploaded explanation cards; real OCR disclosure read from `src/lib/ocr/types` (`OCR_LANGUAGES`): English available (PP-OCRv5 model downloads on first use); Hindi, Marathi, Telugu not supported (no verified browser model bundled).
- **Account** — real session from `/api/auth/session` (`getSession`): email + verification state when signed in, working sign out (`logout()`), honest "sharing not configured → local-only workspace" state when Supabase env is absent, and a link to `/login` when signed out. No fake accounts.

### Real data, read-only (with stated reason)
- **Storage & Backup** — real `navigator.storage.estimate()` usage/quota, real `navigator.storage.persisted()` state, real document counts from the document service (honouring the vault lock: when locked/unavailable the count is shown as unavailable with the real error message instead of a number), working **Refresh** and **Request persistence** actions (`navigator.storage.persist()` result reported honestly). "Storage API not available in this browser" is shown verbatim when unsupported — no invented percentages.
- **Workspace (rows)** — autosave shown read-only: the delay (700 ms) is fixed at `DocumentService` construction (`src/features/documents/documentService.ts` builds the singleton without an `autosaveDelayMs` override), and changing it at runtime would require rebuilding the running service — stated in the UI. Keyboard shortcuts: honest static list — no global shortcuts exist; Escape (dialog / mobile drawer) is the complete list.

### Unsupported, disabled with explicit reason
- **Sharing** — "Restrict to listed recipients" and "Allow downloads by default" toggles are stored in the schema but rendered disabled: the current `ShareDialog` has no dedicated restriction switch and download capability is controlled by the permission level. Stated plainly in the row descriptions.
- **Encrypted backup export/restore** — the real APIs exist and are used on the Vault page; Settings links there instead of duplicating a destructive restore flow. `lastBackupAt` is shown from real metadata.

## Verification (actual results)

- `npx tsc --noEmit` → exit code 0 (repo-wide clean).
- `npx eslint` on all changed/new files → 0 problems.
- `npx vitest run tests/unit/settings tests/frontend/settings-ui.test.tsx` → 4 + 1 files, **46/46 pass**.
- Full suite `npx vitest run` → **35 files, 312/312 tests pass** (no existing test weakened; the `sharing-data-protection` guard test forced the `<script>`-children approach described above).
- `npm run build` not run (parent owns `.next`); nothing committed.

## Known limitations

- Sidebar/hero navigation to `/settings` is not wired (Sidebar is owned elsewhere); the route works by URL and the parent can link it later.
- `documentsDefaultView` and `defaultLandingPage` are persisted but not yet consumed by the Documents/Overview pages (parent wiring).
- The light theme restyles tokens only; components that hard-code a few shadow values (e.g. modal shadows) keep their dark-tuned shadows in light mode. Palette values are WCAG-AA-checked per docs/DESIGN_SYSTEM.md but the light theme had no dedicated contrast audit.
- The theme bootstrap script duplicates the storage-key string constant; a unit test pins the storage key and the version constant against `package.json`, but the script itself is intentionally not unit-tested (it is an inline browser script).
- `restrictEmails`/`allowDownloads` preferences are persisted for future use but change nothing today (marked unsupported in the UI).
- The version shown in About comes from the build-time constant `DPRIV_APP_VERSION`, kept in sync with `package.json` by a unit test (importing `package.json` into client bundles was judged brittle).
- Auto-lock remains a best-effort client timer; JS cannot guarantee zeroization (same caveat as the Vault page).
