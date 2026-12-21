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

  useEffect(() => { void getSession().then((session) => { setConfigured(session.configured); if (session.user) router.replace("/sharing"); }).catch((nextError: Error) => setError(nextError.message)); }, [router]);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(null); setNotice(null);
    try {
      if (mode === "login") { await login(email, password); router.push("/sharing"); }
      else { const result = await signUp(email, password); setNotice(result.verificationRequired ? "Check your email for the verification link. Document contents remain encrypted and are not sent to the authentication provider." : "Account created."); }
    } catch (nextError) { setError(nextError instanceof Error ? nextError.message : "Authentication failed."); } finally { setBusy(false); }
  };

  return <div className="mx-auto max-w-5xl"><div className="max-w-md rounded-md border border-line bg-panel p-5"><div className="flex items-start gap-3"><LockKeyhole className="mt-0.5 size-5 text-primary" aria-hidden="true" /><div><p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">Secure sharing</p><h1 className="mt-1 text-xl font-semibold text-ink">{mode === "login" ? "Sign in to share" : "Create a sharing account"}</h1><p className="mt-2 text-sm leading-6 text-ink-secondary">Your local vault key never leaves this device. Supabase Auth processes only your account email and session.</p></div></div>
    {configured === false && <div className="mt-4"><InlineNotice tone="warning">Secure sharing is not configured. Add the Supabase variables from `.env.example` to enable account access. Your local documents and vault remain usable.</InlineNotice></div>}
    {error && <div className="mt-4"><InlineNotice tone="danger" role="alert">{error}</InlineNotice></div>}{notice && <div className="mt-4"><InlineNotice tone="success" role="status">{notice}</InlineNotice></div>}
    <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4"><label htmlFor="account-email" className="block text-sm font-medium text-ink">Email<input id="account-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-sm text-ink" /></label><label htmlFor="account-password" className="block text-sm font-medium text-ink">Password<input id="account-password" type="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-sm text-ink" /></label><Button type="submit" variant="primary" disabled={busy || configured === false}>{mode === "login" ? "Sign in" : "Create account"}</Button></form>
    <div className="mt-5 border-t border-line pt-4"><button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(null); setNotice(null); }} className="text-sm font-medium text-primary hover:text-primary-hover">{mode === "login" ? "Need an account? Create one" : "Already have an account? Sign in"}</button></div>
    <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-ink-muted"><Mail className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />Email verification is required for recipient-restricted shares.</p><p className="mt-2 flex items-start gap-2 text-xs leading-5 text-ink-muted"><ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />Only encrypted share objects are uploaded.</p>
  </div></div>;
}
