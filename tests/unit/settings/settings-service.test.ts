import { describe, expect, it, vi } from "vitest";
import { SettingsService } from "@/lib/settings/settings-service";
import { DEFAULT_SETTINGS, createDefaultSettings } from "@/lib/settings/settings-defaults";
import { SETTINGS_STORAGE_KEY, type SettingsStorage } from "@/lib/settings/settings-types";

class MemoryStorage implements SettingsStorage {
  private map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  dump(): string | null {
    return this.getItem(SETTINGS_STORAGE_KEY);
  }
}

class ThrowingStorage implements SettingsStorage {
  getItem(): string | null {
    throw new Error("storage blocked");
  }

  setItem(): void {
    throw new Error("storage blocked");
  }

  removeItem(): void {
    throw new Error("storage blocked");
  }
}

describe("SettingsService persistence", () => {
  it("returns defaults when nothing is stored", () => {
    const service = new SettingsService(new MemoryStorage());
    expect(service.get()).toEqual(DEFAULT_SETTINGS);
    expect(service.degraded).toBe(false);
  });

  it("persists changes and round-trips through a fresh service", () => {
    const storage = new MemoryStorage();
    const service = new SettingsService(storage);
    service.set({ theme: "light", vaultAutoLockMinutes: 5, shareDefaults: { permission: "editor" } });

    expect(storage.dump()).not.toBeNull();
    const reloaded = new SettingsService(storage);
    const loaded = reloaded.get();
    expect(loaded.theme).toBe("light");
    expect(loaded.vaultAutoLockMinutes).toBe(5);
    expect(loaded.shareDefaults.permission).toBe("editor");
    expect(loaded.shareDefaults.watermark).toBe(true);
  });

  it("falls back to defaults and repairs corrupt stored JSON", () => {
    const storage = new MemoryStorage();
    storage.setItem(SETTINGS_STORAGE_KEY, "{not json!!");
    const service = new SettingsService(storage);
    expect(service.get()).toEqual(DEFAULT_SETTINGS);
    expect(service.rejectedKeys).toEqual(["schemaVersion"]);
    // The corrupt value is replaced with a valid payload.
    const reloaded = new SettingsService(storage);
    expect(reloaded.get()).toEqual(DEFAULT_SETTINGS);
  });

  it("falls back to defaults on a version bump instead of misreading fields", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...createDefaultSettings(), schemaVersion: 99, theme: "light" })
    );
    const service = new SettingsService(storage);
    expect(service.get().theme).toBe("dark");
  });

  it("degrades honestly when storage throws", () => {
    const service = new SettingsService(new ThrowingStorage());
    expect(service.get()).toEqual(DEFAULT_SETTINGS);
    expect(service.degraded).toBe(true);
    expect(service.degradationReason).toContain("Local storage");
    // set() still works for the session without throwing.
    expect(service.set({ theme: "light" }).settings.theme).toBe("light");
    expect(service.degraded).toBe(true);
  });

  it("works with no storage at all", () => {
    const service = new SettingsService(null);
    expect(service.get()).toEqual(DEFAULT_SETTINGS);
    expect(service.set({ density: "comfortable" }).settings.density).toBe("comfortable");
    expect(service.get().density).toBe("comfortable");
  });
});

describe("SettingsService change notification", () => {
  it("notifies subscribers on real changes", () => {
    const service = new SettingsService(new MemoryStorage());
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);
    service.set({ theme: "light" });
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    service.set({ theme: "dark" });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not notify when a set changes nothing", () => {
    const service = new SettingsService(new MemoryStorage());
    const listener = vi.fn();
    service.subscribe(listener);
    service.set({ theme: service.get().theme });
    expect(listener).not.toHaveBeenCalled();
  });

  it("reset restores defaults and notifies", () => {
    const service = new SettingsService(new MemoryStorage());
    service.set({ theme: "light", confirmBeforeRedact: false });
    const listener = vi.fn();
    service.subscribe(listener);
    const after = service.reset();
    expect(after).toEqual(DEFAULT_SETTINGS);
    expect(listener).toHaveBeenCalled();
  });

  it("reports rejected keys from set()", () => {
    const service = new SettingsService(new MemoryStorage());
    const result = service.set({ theme: "magenta" } as never);
    expect(result.rejected).toEqual(["theme"]);
    expect(service.rejectedKeys).toEqual(["theme"]);
    expect(service.get().theme).toBe("dark");
  });
});
