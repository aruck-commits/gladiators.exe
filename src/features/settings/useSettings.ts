"use client";

import { useSyncExternalStore } from "react";
import { getSettingsService } from "@/lib/settings/settings-service";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings-defaults";
import type { DprivSettings } from "@/lib/settings/settings-types";

const service = getSettingsService();

function subscribe(listener: () => void): () => void {
  return service.subscribe(listener);
}

function getSnapshot(): DprivSettings {
  return service.get();
}

function getServerSnapshot(): DprivSettings {
  return DEFAULT_SETTINGS;
}

/** Live view of the persisted settings; re-renders on every service change. */
export function useSettings(): DprivSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
