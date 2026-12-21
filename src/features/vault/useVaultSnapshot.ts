"use client";

import { useSyncExternalStore } from "react";
import { getVaultSnapshot, subscribeVault } from "@/lib/vault";
import type { VaultSnapshot } from "@/lib/vault";

const serverSnapshot: VaultSnapshot = { status: "loading", configured: false, unlocked: false, metadata: null };

export function useVaultSnapshot(): VaultSnapshot {
  return useSyncExternalStore(subscribeVault, getVaultSnapshot, () => serverSnapshot);
}
