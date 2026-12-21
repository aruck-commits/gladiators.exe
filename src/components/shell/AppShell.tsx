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
    <div className="min-h-screen bg-canvas p-2 text-ink sm:p-3">
      <div className="flex min-h-[calc(100vh-1rem)] overflow-hidden rounded-xl border border-line bg-app-bg sm:min-h-[calc(100vh-1.5rem)]">
        <div className="sticky top-0 hidden h-[calc(100vh-1.5rem)] lg:block">
          <Sidebar activePath={pathname} />
        </div>

        {drawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              aria-label="Dismiss navigation"
              className="absolute inset-0 cursor-default bg-black/70"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="absolute inset-y-0 left-0">
              <Sidebar
                activePath={pathname}
                onClose={() => setDrawerOpen(false)}
                closeControl
                className="h-full shadow-xl"
              />
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar pathname={pathname} onMenuClick={() => setDrawerOpen(true)} />
          <main className="min-w-0 flex-1 px-4 py-5 md:px-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
