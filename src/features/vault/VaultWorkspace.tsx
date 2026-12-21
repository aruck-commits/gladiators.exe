"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Copy, Download, KeyRound, LockKeyhole, LockOpen, RefreshCw, ShieldCheck, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { useVaultSnapshot } from "./useVaultSnapshot";
import { vaultService } from "@/lib/vault";
import type { VaultProgress } from "@/lib/vault";

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  return fallback;
}

function Field({ id, label, type = "text", value, onChange, autoComplete }: { id: string; label: string; type?: string; value: string; onChange: (value: string) => void; autoComplete?: string }) {
  return <label htmlFor={id} className="block text-sm font-medium text-ink"><span>{label}</span><input id={id} type={type} value={value} autoComplete={autoComplete} onChange={(event) => onChange(event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-sm text-ink placeholder:text-ink-muted" /></label>;
}

function RecoveryKeyPanel({ recoveryKey, onConfirmed }: { recoveryKey: string; onConfirmed: () => void }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(recoveryKey);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([recoveryKey], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "dpriv-recovery-key.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return <div className="rounded-md border border-warning/50 bg-warning-soft p-4">
    <div className="flex items-start gap-3"><KeyRound className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" /><div><h2 className="text-sm font-semibold text-ink">Save your recovery key</h2><p className="mt-1 text-sm leading-6 text-ink-secondary">This is the only recovery key for this vault. Save it outside this device. DPRIV never stores the raw key.</p></div></div>
    <code className="mt-4 block break-all rounded-md border border-line bg-app-bg px-3 py-3 text-sm leading-6 text-ink">{recoveryKey}</code>
    <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void copy()} leadingIcon={copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}>{copied ? "Copied" : "Copy key"}</Button><Button variant="secondary" onClick={download} leadingIcon={<Download className="size-4" aria-hidden="true" />}>Download key</Button></div>
    <label className="mt-4 flex items-start gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} className="mt-1 size-4 accent-primary" />I saved this recovery key somewhere safe.</label>
    <Button variant="primary" className="mt-4" disabled={!saved} onClick={onConfirmed}>Continue vault setup</Button>
  </div>;
}

export function VaultWorkspace() {
  const snapshot = useVaultSnapshot();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newConfirmPassword, setNewConfirmPassword] = useState("");
  const [setupRecoveryKey, setSetupRecoveryKey] = useState<string | null>(null);
  const [rotationRecoveryKey, setRotationRecoveryKey] = useState<string | null>(null);
  const [restorePassword, setRestorePassword] = useState("");
  const [restoreKey, setRestoreKey] = useState("");
  const [restoreReplace, setRestoreReplace] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [showRestore, setShowRestore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<VaultProgress | null>(null);
  const [storage, setStorage] = useState<StorageEstimate | null>(null);

  useEffect(() => {
    if (!snapshot.unlocked) return;
    void vaultService.estimateStorage().then(setStorage).catch(() => setStorage(null));
  }, [snapshot.unlocked]);

  const run = async (action: () => Promise<void>, success?: string) => {
    setBusy(true); setError(null); setNotice(null);
    try { await action(); if (success) setNotice(success); } catch (nextError) { setError(errorMessage(nextError, "The vault operation could not be completed.")); } finally { setBusy(false); }
  };

  const prepareSetup = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(null);
    try { const result = await vaultService.prepareVault(password, confirmPassword); setSetupRecoveryKey(result.recoveryKey); } catch (nextError) { setError(errorMessage(nextError, "The vault could not be prepared.")); } finally { setBusy(false); }
  };

  const completeSetup = () => void run(async () => { await vaultService.completeVaultSetup(setProgress); setSetupRecoveryKey(null); setPassword(""); setConfirmPassword(""); setProgress(null); }, "Vault created. Existing local documents are encrypted on this device.");
  const unlock = (event: FormEvent) => { event.preventDefault(); return run(() => vaultService.unlock(password), "Vault unlocked.").then(() => setPassword("")); };
  const recover = (event: FormEvent) => { event.preventDefault(); return run(() => vaultService.recoverWithKey(recoveryKey, newPassword, newConfirmPassword), "Access recovered. Your new password is active.").then(() => { setRecoveryKey(""); setNewPassword(""); setNewConfirmPassword(""); }); };
  const exportBackup = () => void run(async () => { const backup = await vaultService.exportBackup(); const url = URL.createObjectURL(new Blob([backup.content], { type: "application/vnd.dpriv.backup+json" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = backup.filename; anchor.click(); URL.revokeObjectURL(url); setNotice(`Encrypted backup exported: ${backup.filename} (${(backup.size / 1024).toFixed(1)} KB).`); });
  const restoreBackup = () => void run(async () => { if (!restoreFile) throw new Error("Choose a .dpriv backup first."); if (!restorePassword && !restoreKey) throw new Error("Enter the backup password or recovery key."); await vaultService.restoreBackup(restoreFile, { password: restorePassword || undefined, recoveryKey: restoreKey || undefined, replaceExisting: restoreReplace }); setShowRestore(false); setRestoreFile(null); setRestorePassword(""); setRestoreKey(""); }, "Backup restored. The vault is unlocked.");
  const prepareRotation = () => void run(async () => { const nextKey = await vaultService.prepareRecoveryRotation(); setRotationRecoveryKey(nextKey); });
  const completeRotation = () => void run(async () => { await vaultService.completeRecoveryRotation(); setRotationRecoveryKey(null); }, "Recovery key rotated.");

  if (snapshot.status === "loading") return <div className="mx-auto max-w-5xl"><div className="h-32 animate-pulse rounded-md border border-line bg-panel" aria-label="Loading vault" /></div>;

  return <div className="mx-auto max-w-5xl">
    <header className="border-b border-line pb-5"><p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">Storage</p><div className="mt-1 flex flex-wrap items-center gap-3"><h1 className="text-[24px] font-semibold leading-8 text-ink">Encrypted vault</h1>{snapshot.unlocked ? <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success-soft px-2.5 py-1 text-xs text-success"><LockOpen className="size-3.5" aria-hidden="true" />Unlocked</span> : snapshot.configured ? <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning-soft px-2.5 py-1 text-xs text-warning"><LockKeyhole className="size-3.5" aria-hidden="true" />Locked</span> : null}</div><p className="mt-1 max-w-2xl text-sm text-ink-secondary">Encrypt documents, folders, versions and trash records locally with a password-protected vault key.</p></header>
    {error && <div className="mt-4"><InlineNotice tone="danger" role="alert">{error}<button type="button" className="ml-2 font-semibold underline" onClick={() => setError(null)}>Dismiss</button></InlineNotice></div>}
    {notice && <div className="mt-4"><InlineNotice tone="success" role="status">{notice}</InlineNotice></div>}

    {!snapshot.configured && !setupRecoveryKey && <section className="mt-5 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]"><form onSubmit={(event) => void prepareSetup(event)} className="rounded-md border border-line bg-panel p-5"><div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 size-5 text-primary" aria-hidden="true" /><div><h2 className="text-base font-semibold text-ink">Create your local vault</h2><p className="mt-1 text-sm leading-6 text-ink-secondary">A random 256-bit data key will encrypt your existing documents. Your password only wraps that key; it is never stored.</p></div></div><div className="mt-5 space-y-4"><Field id="vault-password" label="Master password" type="password" value={password} onChange={setPassword} autoComplete="new-password" /><Field id="vault-password-confirm" label="Confirm password" type="password" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" /></div><Button type="submit" variant="primary" className="mt-5" disabled={busy || !password || !confirmPassword}>Generate recovery key</Button></form><div className="rounded-md border border-line bg-panel p-5"><h2 className="text-sm font-semibold text-ink">Before you continue</h2><ul className="mt-3 space-y-2 text-sm leading-6 text-ink-secondary"><li>Existing local documents will be encrypted after you confirm the recovery key.</li><li>The recovery key cannot be regenerated if both it and the password are lost.</li><li>Browser storage is local protection, not an external backup.</li></ul></div></section>}

    {!snapshot.configured && setupRecoveryKey && <section className="mt-5 max-w-2xl"><RecoveryKeyPanel recoveryKey={setupRecoveryKey} onConfirmed={completeSetup} />{progress && <p className="mt-3 text-sm text-ink-secondary">{progress.phase === "encrypting" ? "Encrypting existing local records…" : progress.phase === "verifying" ? "Verifying encrypted records…" : "Finishing vault setup…"}</p>}</section>}

    {snapshot.configured && !snapshot.unlocked && <section className="mt-5 grid gap-5 lg:grid-cols-2"><form onSubmit={(event) => void unlock(event)} className="rounded-md border border-line bg-panel p-5"><div className="flex items-start gap-3"><LockKeyhole className="mt-0.5 size-5 text-primary" aria-hidden="true" /><div><h2 className="text-base font-semibold text-ink">Unlock vault</h2><p className="mt-1 text-sm text-ink-secondary">Document access is blocked until the vault is unlocked.</p></div></div><div className="mt-5"><Field id="unlock-password" label="Master password" type="password" value={password} onChange={setPassword} autoComplete="current-password" /></div><Button type="submit" variant="primary" className="mt-5" disabled={busy || !password}>Unlock</Button></form><form onSubmit={(event) => void recover(event)} className="rounded-md border border-line bg-panel p-5"><div className="flex items-start gap-3"><KeyRound className="mt-0.5 size-5 text-warning" aria-hidden="true" /><div><h2 className="text-base font-semibold text-ink">Recover access</h2><p className="mt-1 text-sm text-ink-secondary">Use your saved recovery key to set a new master password.</p></div></div><div className="mt-5 space-y-4"><Field id="recovery-key" label="Recovery key" value={recoveryKey} onChange={setRecoveryKey} autoComplete="off" /><Field id="recovery-new-password" label="New password" type="password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" /><Field id="recovery-new-password-confirm" label="Confirm new password" type="password" value={newConfirmPassword} onChange={setNewConfirmPassword} autoComplete="new-password" /></div><Button type="submit" variant="secondary" className="mt-5" disabled={busy || !recoveryKey || !newPassword || !newConfirmPassword}>Recover and unlock</Button></form>{snapshot.status === "migrating" && <div className="lg:col-span-2"><InlineNotice tone="warning">A previous encryption migration was interrupted. Enter the original master password to safely resume it. Original plaintext records are kept until verification completes.</InlineNotice></div>}</section>}

    {snapshot.unlocked && <section className="mt-5 space-y-5"><div className="grid gap-3 md:grid-cols-3"><div className="rounded-md border border-line bg-panel p-4"><p className="text-xs uppercase tracking-wide text-ink-muted">Protection</p><p className="mt-2 text-sm font-semibold text-success">AES-256-GCM enabled</p><p className="mt-1 text-xs leading-5 text-ink-secondary">Titles, content, folders, versions and trash are encrypted before persistence.</p></div><div className="rounded-md border border-line bg-panel p-4"><p className="text-xs uppercase tracking-wide text-ink-muted">Password KDF</p><p className="mt-2 text-sm font-semibold text-ink">PBKDF2 · 600,000 iterations</p><p className="mt-1 text-xs leading-5 text-ink-secondary">A unique salt protects the password wrapper.</p></div><div className="rounded-md border border-line bg-panel p-4"><p className="text-xs uppercase tracking-wide text-ink-muted">Storage usage</p><p className="mt-2 text-sm font-semibold text-ink">{storage?.usage !== undefined && storage?.quota ? `${Math.round((storage.usage / storage.quota) * 100)}% used` : "Unavailable"}</p><p className="mt-1 text-xs leading-5 text-ink-secondary">Based on the browser Storage API when available.</p></div></div>
      <div className="grid gap-5 lg:grid-cols-2"><section className="rounded-md border border-line bg-panel p-5"><h2 className="text-sm font-semibold text-ink">Vault actions</h2><div className="mt-4 flex flex-wrap gap-2"><Button variant="danger-ghost" onClick={() => { vaultService.lock(); setNotice("Vault locked. Document access is disabled."); }} leadingIcon={<LockKeyhole className="size-4" aria-hidden="true" />}>Lock vault</Button><Button variant="secondary" onClick={() => { setShowPasswordChange(!showPasswordChange); setError(null); }}>Change password</Button><Button variant="secondary" onClick={prepareRotation} leadingIcon={<RefreshCw className="size-4" aria-hidden="true" />}>Rotate recovery key</Button></div>{showPasswordChange && <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await vaultService.changePassword(newPassword, newConfirmPassword); setNewPassword(""); setNewConfirmPassword(""); setShowPasswordChange(false); }, "Password changed without re-encrypting document records."); }} className="mt-4 space-y-4 border-t border-line pt-4"><Field id="change-password" label="New password" type="password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" /><Field id="change-password-confirm" label="Confirm new password" type="password" value={newConfirmPassword} onChange={setNewConfirmPassword} autoComplete="new-password" /><Button type="submit" variant="primary" disabled={busy || !newPassword || !newConfirmPassword}>Save password</Button></form>}</section><section className="rounded-md border border-line bg-panel p-5"><h2 className="text-sm font-semibold text-ink">Encrypted backups</h2><p className="mt-1 text-sm leading-6 text-ink-secondary">Backups contain authenticated encrypted records and can be restored in a fresh browser.</p><div className="mt-4 flex flex-wrap gap-2"><Button variant="primary" onClick={exportBackup} disabled={busy} leadingIcon={<Download className="size-4" aria-hidden="true" />}>Export .dpriv backup</Button><Button variant="secondary" onClick={() => setShowRestore(!showRestore)} leadingIcon={<Upload className="size-4" aria-hidden="true" />}>Restore backup</Button></div>{snapshot.metadata?.lastBackupAt && <p className="mt-3 text-xs text-ink-muted">Last backup: {new Date(snapshot.metadata.lastBackupAt).toLocaleString()}</p>}{showRestore && <div className="mt-4 space-y-4 border-t border-line pt-4"><label className="block text-sm font-medium text-ink" htmlFor="backup-file">Backup file<input ref={uploadRef} id="backup-file" type="file" accept=".dpriv,application/vnd.dpriv.backup+json,application/json" onChange={(event) => setRestoreFile(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full text-sm text-ink-secondary file:mr-3 file:rounded-md file:border-0 file:bg-panel-raised file:px-3 file:py-2 file:text-sm file:text-ink" /></label><Field id="backup-password" label="Backup password (or use recovery key)" type="password" value={restorePassword} onChange={setRestorePassword} autoComplete="current-password" /><Field id="backup-recovery-key" label="Backup recovery key (optional)" value={restoreKey} onChange={setRestoreKey} autoComplete="off" /><label className="flex items-start gap-2 text-sm text-warning"><input type="checkbox" checked={restoreReplace} onChange={(event) => setRestoreReplace(event.target.checked)} className="mt-1 size-4 accent-primary" />I understand this will replace the current local vault and its documents.</label><Button variant="danger-ghost" onClick={restoreBackup} disabled={busy || !restoreFile || !restoreReplace}>Restore and replace vault</Button></div>}</section></div>
      {rotationRecoveryKey && <RecoveryKeyPanel recoveryKey={rotationRecoveryKey} onConfirmed={completeRotation} />}
      <InlineNotice tone="warning">The vault auto-locks after 15 minutes without activity. Locking clears the in-memory working key reference, but JavaScript cannot guarantee zeroization of every string or object already held by the browser. Keep a separate encrypted backup for recovery from device loss.</InlineNotice>
    </section>}

    {snapshot.configured && !snapshot.unlocked && <p className="mt-5 text-xs leading-5 text-ink-muted">If both the master password and recovery key are lost, encrypted documents cannot be recovered. The vault remains local; no account or server can reset it.</p>}
  </div>;
}
