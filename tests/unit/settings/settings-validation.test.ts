import { describe, expect, it } from "vitest";
import {
  applySettingsPatch,
  MAX_REDACTION_LABEL_LENGTH,
  parseStoredSettings,
  serializeSettings,
} from "@/lib/settings/settings-validation";
import { createDefaultSettings } from "@/lib/settings/settings-defaults";
import { SETTINGS_SCHEMA_VERSION } from "@/lib/settings/settings-types";

describe("parseStoredSettings", () => {
  it("rejects non-object payloads", () => {
    for (const raw of [null, undefined, "dark", 42, []]) {
      expect(parseStoredSettings(raw).settings).toBeNull();
    }
  });

  it("rejects corrupt JSON shapes (string instead of object)", () => {
    const raw = JSON.parse('"not-an-object"');
    expect(parseStoredSettings(raw).settings).toBeNull();
  });

  it("rejects payloads with a missing or bumped schema version", () => {
    expect(parseStoredSettings({ theme: "light" }).settings).toBeNull();
    expect(parseStoredSettings({ ...createDefaultSettings(), schemaVersion: SETTINGS_SCHEMA_VERSION + 1 }).settings).toBeNull();
  });

  it("accepts a valid stored payload", () => {
    const stored = {
      ...createDefaultSettings(),
      theme: "light",
      vaultAutoLockMinutes: 5,
      shareDefaults: { ...createDefaultSettings().shareDefaults, expiry: "24h", permission: "editor" },
    };
    const { settings, rejected } = parseStoredSettings(stored);
    expect(settings).not.toBeNull();
    expect(settings?.theme).toBe("light");
    expect(settings?.vaultAutoLockMinutes).toBe(5);
    expect(settings?.shareDefaults.expiry).toBe("24h");
    expect(settings?.shareDefaults.permission).toBe("editor");
    expect(rejected).toEqual([]);
  });

  it("keeps defaults for wrong-typed values and reports them", () => {
    const raw = {
      schemaVersion: 1,
      theme: "purple",
      density: "spacious",
      reduceMotion: true,
      documentsDefaultView: "table",
      defaultLandingPage: "vault",
      redactionDefaultLabel: 7,
      confirmBeforeRedact: "yes",
      vaultAutoLockMinutes: 99,
      shareDefaults: { expiry: "forever", permission: "owner", watermark: "yes" },
    };
    const { settings, rejected } = parseStoredSettings(raw);
    const defaults = createDefaultSettings();
    expect(settings).toEqual(defaults);
    expect(rejected).toEqual([
      "theme",
      "density",
      "reduceMotion",
      "documentsDefaultView",
      "defaultLandingPage",
      "redactionDefaultLabel",
      "confirmBeforeRedact",
      "vaultAutoLockMinutes",
      "shareDefaults.expiry",
      "shareDefaults.permission",
      "shareDefaults.watermark",
    ]);
  });

  it("drops unknown keys instead of crashing", () => {
    const raw = { ...createDefaultSettings(), hackerField: "x", shareDefaults: { ...createDefaultSettings().shareDefaults, evil: true } };
    const { settings, rejected } = parseStoredSettings(raw);
    expect(settings).toEqual(createDefaultSettings());
    expect(rejected).toEqual([]);
    expect((settings as unknown as Record<string, unknown>).hackerField).toBeUndefined();
  });

  it("normalizes the redaction label (trim, cap length)", () => {
    const longLabel = `  ${"a".repeat(MAX_REDACTION_LABEL_LENGTH + 50)}  `;
    const { settings } = parseStoredSettings({ schemaVersion: 1, redactionDefaultLabel: longLabel });
    expect(settings?.redactionDefaultLabel.length).toBe(MAX_REDACTION_LABEL_LENGTH);
    expect(settings?.redactionDefaultLabel).toBe(settings?.redactionDefaultLabel.trim());
  });
});

describe("applySettingsPatch", () => {
  it("applies valid patch keys", () => {
    const current = createDefaultSettings();
    const { settings, rejected } = applySettingsPatch(current, {
      theme: "system",
      vaultAutoLockMinutes: 30,
      shareDefaults: { requirePassword: true, permission: "downloader" },
    });
    expect(rejected).toEqual([]);
    expect(settings.theme).toBe("system");
    expect(settings.vaultAutoLockMinutes).toBe(30);
    expect(settings.shareDefaults.requirePassword).toBe(true);
    expect(settings.shareDefaults.permission).toBe("downloader");
    // Untouched keys keep their current value.
    expect(settings.shareDefaults.watermark).toBe(true);
    expect(settings.density).toBe(current.density);
  });

  it("keeps current values for invalid patch keys and reports them", () => {
    const current = createDefaultSettings();
    const patch = {
      theme: "violet",
      vaultAutoLockMinutes: 7,
      confirmBeforeRedact: "sure" as unknown,
      shareDefaults: { expiry: "century", watermark: null },
    } as never;
    const { settings, rejected } = applySettingsPatch(current, patch);
    expect(settings.theme).toBe(current.theme);
    expect(settings.vaultAutoLockMinutes).toBe(current.vaultAutoLockMinutes);
    expect(settings.confirmBeforeRedact).toBe(true);
    expect(settings.shareDefaults.expiry).toBe(current.shareDefaults.expiry);
    expect(settings.shareDefaults.watermark).toBe(true);
    expect(rejected).toEqual(
      expect.arrayContaining([
        "theme",
        "vaultAutoLockMinutes",
        "confirmBeforeRedact",
        "shareDefaults.expiry",
        "shareDefaults.watermark",
      ])
    );
  });

  it("rejects unknown patch keys", () => {
    const { rejected, settings } = applySettingsPatch(createDefaultSettings(), {
      evilKey: "x",
    } as never);
    expect(rejected).toEqual(["evilKey"]);
    expect(settings).toEqual(createDefaultSettings());
  });

  it("does not mutate the current settings object", () => {
    const current = createDefaultSettings();
    applySettingsPatch(current, { theme: "light" });
    expect(current.theme).toBe("dark");
  });
});

describe("serializeSettings", () => {
  it("round-trips through parseStoredSettings", () => {
    const settings = applySettingsPatch(createDefaultSettings(), {
      theme: "light",
      density: "comfortable",
      reduceMotion: "off",
      documentsDefaultView: "grid",
      defaultLandingPage: "documents",
      redactionDefaultLabel: "[REDACTED]",
      confirmBeforeRedact: false,
      vaultAutoLockMinutes: 5,
      shareDefaults: { expiry: "30d", permission: "commenter", requirePassword: true, watermark: false },
    }).settings;
    const parsed = parseStoredSettings(JSON.parse(serializeSettings(settings)));
    expect(parsed.settings).toEqual(settings);
    expect(parsed.rejected).toEqual([]);
  });
});
