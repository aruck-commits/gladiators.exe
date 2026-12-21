import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createDefaultSettings,
  DEFAULT_SETTINGS,
  DPRIV_APP_NAME,
  DPRIV_APP_TAGLINE,
  DPRIV_APP_VERSION,
} from "@/lib/settings/settings-defaults";

const repoRoot = resolve(__dirname, "../../..");

describe("settings defaults", () => {
  it("matches the documented default preference set", () => {
    expect(DEFAULT_SETTINGS).toEqual({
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
    });
  });

  it("keeps the build-time app metadata honest", () => {
    expect(DPRIV_APP_NAME).toBe("DPRIV");
    expect(DPRIV_APP_TAGLINE).toBe("Private documents, done right.");
  });

  it("stays in sync with package.json (version shown in About)", () => {
    const pkg = JSON.parse(readFileSync(resolve(repoRoot, "package.json"), "utf8")) as { version: string };
    expect(DPRIV_APP_VERSION).toBe(pkg.version);
  });

  it("createDefaultSettings returns an independent copy", () => {
    const fresh = createDefaultSettings();
    fresh.theme = "light";
    fresh.shareDefaults.watermark = false;
    expect(DEFAULT_SETTINGS.theme).toBe("dark");
    expect(DEFAULT_SETTINGS.shareDefaults.watermark).toBe(true);
  });

  it("never contains secret material", () => {
    const serialized = JSON.stringify(DEFAULT_SETTINGS).toLowerCase();
    for (const forbidden of ["password:", "recoverykey", "vaultid", "apikey", "secret"]) {
      expect(serialized.includes(forbidden)).toBe(false);
    }
  });
});
