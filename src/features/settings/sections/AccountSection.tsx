"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogIn, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import {
  SettingsAction,
  SettingsNotice,
  SettingsSection,
  SettingsStatus,
} from "../components";
import { getSession, logout } from "@/lib/sharing/auth-client";

type AccountState =
  | { status: "loading" }
  | { status: "signed-in"; email: string; verified: boolean }
  | { status: "signed-out" }
  | { status: "unconfigured" };

/**
 * Real auth state from the sharing session API. When Supabase is not
 * configured the section says so honestly and points at the local workspace.
 */
export function AccountSection() {
  const [state, setState] = useState<AccountState>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getSession()
      .then((session) => {
        if (cancelled) return;
        if (!session.configured) {
          setState({ status: "unconfigured" });
        } else if (session.user) {
          setState({ status: "signed-in", email: session.user.email, verified: session.user.emailConfirmed });
        } else {
          setState({ status: "signed-out" });
        }
      })
      .catch(() => {
        if (!cancelled) setState({ status: "signed-out" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await logout();
      setState({ status: "signed-out" });
      setNotice("Signed out. The local vault and documents are unaffected.");
    } catch {
      setState({ status: "signed-out" });
      setNotice("Signed out locally. The server session may already be gone.");
    } finally {
      setBusy(false);
    }
  };

  const statusItems =
    state.status === "loading"
      ? [{ label: "Account", value: "Checking session…" }]
      : state.status === "signed-in"
        ? [
            { label: "Email", value: state.email },
            {
              label: "Verification",
              value: state.verified ? "Verified" : "Not verified",
              tone: state.verified ? ("success" as const) : ("warning" as const),
            },
            { label: "Role", value: "Sharing + encrypted uploads" },
          ]
        : [{ label: "Account", value: "Not signed in" }, { label: "Email", value: "—" }];

  return (
    <SettingsSection
      id="account"
      title="Account"
      description="Optional sharing account. Document contents are never sent to the account provider."
    >
      <SettingsStatus items={statusItems} />
      {state.status === "signed-in" && (
        <SettingsAction
          label="Sign out"
          description="Ends the sharing session. Your local vault stays unlocked per its auto-lock timer."
          actionLabel={busy ? "Signing out…" : "Sign out"}
          onAction={() => void signOut()}
          disabled={busy}
        />
      )}
      {state.status === "signed-out" && (
        <div className="flex flex-col gap-3 px-4 py-3">
          <SettingsNotice tone="info">
            DPRIV works fully without an account. Signing in only enables encrypted sharing.
          </SettingsNotice>
          <div>
            <Link href="/login">
              <Button variant="primary" size="sm" leadingIcon={<LogIn className="size-3.5" aria-hidden="true" />}>
                Sign in or create account
              </Button>
            </Link>
          </div>
        </div>
      )}
      {state.status === "unconfigured" && (
        <div className="flex flex-col gap-3 px-4 py-3">
          <InlineNotice tone="warning">
            <span className="flex items-start gap-1.5">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
              <span>
                Secure sharing is not configured on this server (no Supabase environment variables).
                DPRIV is running as a local-only workspace: documents, the vault and Privacy Scan
                remain fully usable, and there is no account to sign in to.
              </span>
            </span>
          </InlineNotice>
        </div>
      )}
      {notice && (
        <div className="px-4 py-3">
          <InlineNotice tone="success" role="status">
            {notice}
          </InlineNotice>
        </div>
      )}
    </SettingsSection>
  );
}
