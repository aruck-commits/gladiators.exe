import { beforeEach, describe, expect, it } from "vitest";
import {
  applySettingsToDocument,
  resolveReduceMotion,
  resolveTheme,
} from "@/lib/settings/theme";
import { createDefaultSettings } from "@/lib/settings/settings-defaults";
import type { DprivSettings } from "@/lib/settings/settings-types";

function withOverrides(overrides: Partial<DprivSettings>): DprivSettings {
  return { ...createDefaultSettings(), ...overrides };
}

describe("resolveTheme", () => {
  it("returns explicit preferences unchanged", () => {
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("light", false)).toBe("light");
  });

  it("resolves system against matchMedia state", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

describe("resolveReduceMotion", () => {
  it("returns explicit preferences unchanged", () => {
    expect(resolveReduceMotion("on", false)).toBe("on");
    expect(resolveReduceMotion("off", true)).toBe("off");
  });

  it("resolves system against matchMedia state", () => {
    expect(resolveReduceMotion("system", true)).toBe("on");
    expect(resolveReduceMotion("system", false)).toBe("off");
  });
});

describe("applySettingsToDocument", () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.density;
    delete document.documentElement.dataset.reduceMotion;
  });

  it("sets theme, density and reduce-motion dataset attributes", () => {
    applySettingsToDocument(
      withOverrides({ theme: "light", density: "comfortable", reduceMotion: "on" }),
      false,
      false
    );
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.density).toBe("comfortable");
    expect(document.documentElement.dataset.reduceMotion).toBe("on");
  });

  it("resolves system preferences before writing", () => {
    applySettingsToDocument(
      withOverrides({ theme: "system", reduceMotion: "system" }),
      true,
      false
    );
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.dataset.reduceMotion).toBe("off");
  });
});
