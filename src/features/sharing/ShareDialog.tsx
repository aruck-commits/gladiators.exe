"use client";

import { useState } from "react";
import { Check, Copy, Link2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { Modal } from "@/components/ui/Modal";
import type { DocumentRecord } from "@/lib/document-service";
import type { SharePermission } from "@/lib/sharing/types";
import { createShare } from "@/lib/sharing/client";

export function ShareDialog({ document, open, onClose }: { document: DocumentRecord; open: boolean; onClose: () => void }) {
  const [emails, setEmails] = useState("");
  const [permission, setPermission] = useState<Exclude<SharePermission, "OWNER">>("VIEWER");
  const [accessMode, setAccessMode] = useState<"secret-link" | "password">("secret-link");
  const [password, setPassword] = useState("");
  const [expiry, setExpiry] = useState("none");
  const [watermark, setWatermark] = useState(true);
  const [classification, setClassification] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const recipients = emails.split(/[\n,;]/u).map((email) => email.trim().toLowerCase()).filter(Boolean).map((email) => ({ email, permission }));
      if (recipients.some((item) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(item.email))) throw new Error("Enter valid recipient email addresses.");
      if (accessMode === "password" && password.length < 8) throw new Error("Use at least 8 characters for the share password.");
      const expiresAt = expiry === "none" ? null : new Date(Date.now() + Number(expiry) * 86_400_000).toISOString();
      const result = await createShare(document, { recipients, accessMode, password: accessMode === "password" ? password : undefined, expiresAt, watermark, classification });
      setLink(result.link); setPassword("");
    } catch (nextError) { setError(nextError instanceof Error ? nextError.message : "The share could not be created."); } finally { setBusy(false); }
  };

  const close = () => { setEmails(""); setPermission("VIEWER"); setAccessMode("secret-link"); setPassword(""); setExpiry("none"); setWatermark(true); setClassification(""); setBusy(false); setError(null); setLink(null); setCopied(false); onClose(); };
  const copy = async () => { if (!link) return; try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } };
  return <Modal open={open} title={link ? "Share link ready" : `Share ${document.title}`} onClose={close} size="lg">
    {link ? <div><InlineNotice tone="success" role="status">The original local document was not modified. The uploaded copy is encrypted before it leaves this browser.</InlineNotice><label className="mt-4 block text-sm font-medium text-ink" htmlFor="share-link">Share link<input id="share-link" readOnly value={link} className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-xs text-ink" /></label><div className="mt-3 flex flex-wrap gap-2"><Button variant="primary" onClick={() => void copy()} leadingIcon={copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}>{copied ? "Copied" : "Copy link"}</Button><Button variant="ghost" onClick={close}>Done</Button></div><p className="mt-4 text-xs leading-5 text-ink-muted">Secret-link keys stay in the URL fragment and are not sent to the server. Anyone with the complete link may access it unless recipient restriction or a password is enabled.</p></div> : <div className="space-y-4"><div className="flex items-start gap-2 rounded-md border border-info/40 bg-primary-soft px-3 py-2 text-sm text-ink-secondary"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />The share uses a separate random encryption key. Your local vault key and original document remain local.</div>{error && <InlineNotice tone="danger" role="alert">{error}</InlineNotice>}<label className="block text-sm font-medium text-ink" htmlFor="share-recipients">Recipient emails <span className="font-normal text-ink-muted">(optional, one per line)</span><textarea id="share-recipients" value={emails} onChange={(event) => setEmails(event.target.value)} rows={3} placeholder="person@example.com" className="mt-1.5 w-full rounded-md border border-line bg-app-bg px-3 py-2 text-sm text-ink placeholder:text-ink-muted" /></label><label className="block text-sm font-medium text-ink" htmlFor="share-permission">Recipient permission<select id="share-permission" value={permission} onChange={(event) => setPermission(event.target.value as Exclude<SharePermission, "OWNER">)} className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-sm text-ink"><option value="VIEWER">Viewer</option><option value="COMMENTER">Commenter</option><option value="EDITOR">Editor</option><option value="DOWNLOADER">Downloader</option></select></label><label className="block text-sm font-medium text-ink" htmlFor="share-access-mode">Access protection<select id="share-access-mode" value={accessMode} onChange={(event) => setAccessMode(event.target.value as "secret-link" | "password")} className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-sm text-ink"><option value="secret-link">Secret link</option><option value="password">Share password</option></select></label>{accessMode === "password" && <label className="block text-sm font-medium text-ink" htmlFor="share-password">Share password<input id="share-password" type="password" minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-sm text-ink" /><span className="mt-1 block text-xs font-normal text-ink-muted">The password wraps the share key in this browser. It is never uploaded.</span></label>}<div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium text-ink" htmlFor="share-expiry">Expiry<select id="share-expiry" value={expiry} onChange={(event) => setExpiry(event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-sm text-ink"><option value="none">No expiry</option><option value="1">24 hours</option><option value="7">7 days</option><option value="30">30 days</option></select></label><label className="block text-sm font-medium text-ink" htmlFor="share-classification">Classification <span className="font-normal text-ink-muted">(optional)</span><input id="share-classification" value={classification} onChange={(event) => setClassification(event.target.value)} placeholder="Internal" className="mt-1.5 h-10 w-full rounded-md border border-line bg-app-bg px-3 text-sm text-ink placeholder:text-ink-muted" /></label></div><label className="flex items-start gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={watermark} onChange={(event) => setWatermark(event.target.checked)} className="mt-1 size-4 accent-primary" />Add a visible recipient, access-time and classification watermark.</label><div className="flex justify-end gap-2"><Button variant="ghost" onClick={close}>Cancel</Button><Button variant="primary" onClick={() => void submit()} disabled={busy} leadingIcon={<Link2 className="size-4" aria-hidden="true" />}>{busy ? "Encrypting…" : "Create encrypted share"}</Button></div></div>}
  </Modal>;
}
