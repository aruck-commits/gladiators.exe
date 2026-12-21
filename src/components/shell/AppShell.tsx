"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { useVaultSnapshot } from "@/features/vault/useVaultSnapshot";
import { vaultRuntime, vaultService } from "@/lib/vault";
import { VAULT_AUTO_LOCK_MS } from "@/lib/vault/types";

/** Shared shell: fixed sidebar on desktop, drawer on narrow screens, slim top bar. */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  const vault = useVaultSnapshot();

  // Close the mobile drawer when the route changes (render-phase adjustment).
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setDrawerOpen(false);
  }

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    void vaultRuntime.ensureReady();
  }, []);

  useEffect(() => {
    if (!vault.unlocked) return;
    let timer: number | undefined;
    const resetTimer = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => vaultService.lock(), VAULT_AUTO_LOCK_MS);
    };
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach((event) => window.addEventListener(event, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
    };
  }, [vault.unlocked]);

  return (
    <div className="dpriv-dot-bg h-dvh overflow-hidden bg-canvas p-0 text-ink sm:p-2.5 lg:p-3">
      <div className="flex h-full overflow-hidden bg-app-bg shadow-[0_28px_72px_rgba(0,0,0,0.55)] sm:rounded-2xl sm:border sm:border-line">
        <div className="hidden h-full shrink-0 lg:block">
          <Sidebar activePath={pathname} />
        </div>

        {drawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              aria-label="Dismiss navigation"
              className="absolute inset-0 cursor-default bg-[#0d0f12]/75"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="absolute inset-y-0 left-0">
              <Sidebar
                activePath={pathname}
                onClose={() => setDrawerOpen(false)}
                closeControl
                className="h-full shadow-2xl"
              />
            </div>
          </div>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TopBar
            pathname={pathname}
            onMenuClick={() => setDrawerOpen(true)}
            vaultState={
              !vault.configured ? "unconfigured" : vault.unlocked ? "unlocked" : "locked"
            }
          />
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-7 md:py-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
