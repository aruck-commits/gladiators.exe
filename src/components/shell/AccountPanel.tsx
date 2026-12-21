"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { getSession, logout } from "@/lib/sharing/auth-client";

interface AccountState {
  status: "signed-out" | "signed-in";
  email: string | null;
}

/**
 * Sidebar account block. Reflects the real Supabase session instead of a
 * hardcoded prompt, so a signed-in user never sees "No account connected".
 */
export function AccountPanel() {
  const [state, setState] = useState<AccountState>({ status: "signed-out", email: null });

  useEffect(() => {
    let cancelled = false;
    void getSession()
      .then((session) => {
        if (cancelled) return;
        setState(session.user ? { status: "signed-in", email: session.user.email } : { status: "signed-out", email: null });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "signed-out", email: null });
      });
    return () => { cancelled = true; };
  }, []);

  const signOut = async () => {
    try { await logout(); } catch { /* The session may already be gone server-side. */ }
    setState({ status: "signed-out", email: null });
  };

  if (state.status === "signed-in" && state.email) {
    return (
      <div>
        <div className="flex items-center gap-2.5 rounded-md px-2 py-2">
          <span className="flex size-8 items-center justify-center rounded-full border border-line bg-panel-raised text-xs font-semibold text-ink-secondary" aria-hidden="true">{state.email.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-ink">Sharing account</p>
            <p className="truncate text-[11px] text-ink-muted">{state.email}</p>
          </div>
        </div>
        <button type="button" onClick={() => void signOut()} className="mt-2 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md border border-line bg-panel-raised px-3 text-xs font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink">
          <LogOut className="size-3.5" aria-hidden="true" />
          Sign out
        </button>
        <p className="px-2 pt-2 text-[11px] leading-4 text-ink-muted">Files stay on this device.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2.5 rounded-md px-2 py-2">
        <span className="flex size-8 items-center justify-center rounded-full border border-line bg-panel-raised text-xs font-semibold text-ink-secondary" aria-hidden="true">L</span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-ink">Local workspace</p>
          <p className="truncate text-[11px] text-ink-muted">No account connected</p>
        </div>
      </div>
      <Link href="/login" className="mt-2 flex min-h-10 items-center justify-center rounded-md border border-line bg-panel-raised px-3 text-xs font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink">Sign in for sharing</Link>
      <p className="px-2 pt-2 text-[11px] leading-4 text-ink-muted">Files stay on this device.</p>
    </div>
  );
}
