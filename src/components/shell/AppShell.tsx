"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { useVaultSnapshot } from "@/features/vault/useVaultSnapshot";
import { vaultRuntime, vaultService } from "@/lib/vault";
import { VAULT_AUTO_LOCK_MS } from "@/lib/vault/types";
import { getSettingsService } from "@/lib/settings/settings-service";
import { SettingsThemeProvider } from "@/lib/settings/theme";

/**
 * Root shell switch: the public landing page at "/" renders bare, while every
 * workspace route gets the shared sidebar, top bar and vault auto-lock.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // Theme + density + reduced-motion apply to the landing page too.
  return <SettingsThemeProvider>{renderShell(pathname, children)}</SettingsThemeProvider>;
}

function renderShell(pathname: string, children: ReactNode): ReactNode {
  if (pathname === "/") {
    return <>{children}</>;
  }

  return <WorkspaceShell pathname={pathname}>{children}</WorkspaceShell>;
}

/** Shared shell: fixed sidebar on desktop, drawer on narrow screens, slim top bar. */
function WorkspaceShell({ pathname, children }: { pathname: string; children: ReactNode }) {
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
    // The vault metadata read opens IndexedDB. Deferring it past first paint
    // keeps hydration and the page's own IndexedDB loads unblocked; the
    // snapshot still loads and notifies subscribers afterwards.
    let cancelled = false;
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(() => {
        if (!cancelled) void vaultRuntime.ensureReady();
      }, { timeout: 500 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(handle);
      };
    }
    const handle = window.setTimeout(() => {
      if (!cancelled) void vaultRuntime.ensureReady();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, []);

  // Auto-lock duration follows the Vault & Security settings; the timer is
  // rebuilt whenever the preference changes on a live vault session.
  const [autoLockMs, setAutoLockMs] = useState<number>(VAULT_AUTO_LOCK_MS);
  useEffect(() => {
    const service = getSettingsService();
    const apply = () => {
      const minutes = service.get().vaultAutoLockMinutes;
      setAutoLockMs(minutes * 60 * 1000);
    };
    apply();
    return service.subscribe(apply);
  }, []);

  useEffect(() => {
    if (!vault.unlocked) return;
    let timer: number | undefined;
    const resetTimer = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => vaultService.lock(), autoLockMs);
    };
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach((event) => window.addEventListener(event, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
    };
  }, [vault.unlocked, autoLockMs]);

  return (
    <div className="dpriv-dot-bg h-dvh overflow-hidden p-0 text-ink sm:p-2.5 lg:p-3">
      <div className="dpriv-paper flex h-full overflow-hidden border-line sm:rounded-[22px] sm:border sm:shadow-[0_2px_6px_rgba(0,0,0,0.35),0_30px_70px_-24px_rgba(0,0,0,0.65)]">
        <div className="hidden h-full shrink-0 lg:block">
          <Sidebar activePath={pathname} />
        </div>

        {drawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              aria-label="Dismiss navigation"
              className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="absolute inset-y-0 left-0">
              <Sidebar
                activePath={pathname}
                onClose={() => setDrawerOpen(false)}
                closeControl
                className="h-full shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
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
            <div key={pathname} className="dpriv-page-in">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
