"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { getSession, login, signUp } from "@/lib/sharing/auth-client";

export function LoginWorkspace() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void getSession()
      .then((session) => {
        setConfigured(session.configured);
        if (session.user) router.replace("/sharing");
      })
      .catch((nextError: Error) => setError(nextError.message));
  }, [router]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "login") {
        await login(email, password);
        router.push("/sharing");
      } else {
        const result = await signUp(email, password);
        setNotice(
          result.verificationRequired
            ? "Check your email for the verification link. Document contents remain encrypted and are not sent to the authentication provider."
            : "Account created."
        );
      }
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl py-4">
      <div className="mx-auto max-w-md rounded-xl border border-line bg-panel p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/35 bg-primary-soft text-focus-ring">
            <LockKeyhole className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[12px] font-medium text-ink-muted">Secure sharing</p>
            <h1 className="mt-0.5 text-[20px] font-semibold tracking-[-0.015em] text-ink">
              {mode === "login" ? "Sign in to share" : "Create a sharing account"}
            </h1>
            <p className="mt-1.5 text-[13px] leading-5 text-ink-secondary">
              Your local vault key never leaves this device. Supabase Auth processes only your
              account email and session.
            </p>
          </div>
        </div>

        {configured === false && (
          <div className="mt-4">
            <InlineNotice tone="warning">
              Secure sharing is not configured. Add the Supabase variables from `.env.example` to
              enable account access. Your local documents and vault remain usable.
            </InlineNotice>
          </div>
        )}
        {error && (
          <div className="mt-4">
            <InlineNotice tone="danger" role="alert">
              {error}
            </InlineNotice>
          </div>
        )}
        {notice && (
          <div className="mt-4">
            <InlineNotice tone="success" role="status">
              {notice}
            </InlineNotice>
          </div>
        )}

        <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4">
          <label htmlFor="account-email" className="block text-[13px] font-medium text-ink">
            Email
            <input
              id="account-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink placeholder:text-ink-muted hover:border-line-strong"
            />
          </label>
          <label htmlFor="account-password" className="block text-[13px] font-medium text-ink">
            Password
            <input
              id="account-password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink placeholder:text-ink-muted hover:border-line-strong"
            />
          </label>
          <Button type="submit" variant="primary" className="w-full" disabled={busy || configured === false}>
            {mode === "login" ? "Sign in" : "Create account"}
          </Button>
        </form>

        <div className="mt-5 border-t border-line-subtle pt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError(null);
              setNotice(null);
            }}
            className="text-[13px] font-medium text-focus-ring hover:text-ink"
          >
            {mode === "login" ? "Need an account? Create one" : "Already have an account? Sign in"}
          </button>
        </div>

        <div className="mt-4 space-y-2 rounded-lg border border-line-subtle bg-sidebar-bg/60 p-3">
          <p className="flex items-start gap-2 text-[11.5px] leading-4 text-ink-muted">
            <Mail className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Email verification is required for recipient-restricted shares.
          </p>
          <p className="flex items-start gap-2 text-[11.5px] leading-4 text-ink-muted">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
            Only encrypted share objects are uploaded.
          </p>
        </div>
      </div>
    </div>
  );
}
