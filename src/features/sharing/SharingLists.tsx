"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Inbox,
  LockKeyhole,
  RotateCcw,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { decryptJson } from "@/lib/vault";
import { getSession } from "@/lib/sharing/auth-client";
import {
  listSharesCreated,
  listSharesReceived,
  loadOwnerKey,
  loadOwnerRawShareKey,
  revokeShare,
} from "@/lib/sharing/client";
import { shareKeyFragment } from "@/lib/sharing/share-crypto";
import type { ShareSummary } from "@/lib/sharing/types";

function ShareRow({
  share,
  title,
  owner,
  onRevoke,
  onCopyLink,
  copied,
}: {
  share: ShareSummary;
  title: string;
  owner: boolean;
  onRevoke?: () => void;
  onCopyLink?: () => void;
  copied?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-panel-hover/60">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary-soft text-focus-ring">
        <FileText className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-ink">{title}</p>
        <p className="mt-0.5 text-[12px] tabular-nums text-ink-muted">
          {share.recipients.length
            ? `${share.recipients.length} recipient${share.recipients.length === 1 ? "" : "s"}`
            : "Secret link"}{" "}
          · {share.expiresAt ? `Expires ${new Date(share.expiresAt).toLocaleString()}` : "No expiry"}
        </p>
      </div>
      <StatusBadge tone={share.status === "active" ? "success" : "danger"}>{share.status}</StatusBadge>
      {owner ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {share.status === "active" && onCopyLink && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onCopyLink}
              leadingIcon={
                copied ? (
                  <Check className="size-3.5 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )
              }
            >
              {copied ? "Copied" : "Copy link"}
            </Button>
          )}
          <Link
            href={`/sharing/activity?id=${share.id}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-panel-raised px-3 py-1.5 text-[12px] font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink"
          >
            <Activity className="size-3.5" aria-hidden="true" />
            Activity
          </Link>
          <Button
            variant="danger-ghost"
            size="sm"
            onClick={onRevoke}
            leadingIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
          >
            Revoke
          </Button>
        </div>
      ) : share.accessMode === "password" ? (
        <Link
          href={`/shared/${share.id}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-panel-raised px-3 py-1.5 text-[12px] font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Open
        </Link>
      ) : (
        <span className="text-[12px] text-ink-muted">
          Open with the complete link you received (includes #key)
        </span>
      )}
    </div>
  );
}

function ConfigurationState() {
  return (
    <InlineNotice tone="warning">
      Secure sharing needs Supabase configuration and a verified account. Add the variables from
      `.env.example`; local documents and the vault remain available without it.
    </InlineNotice>
  );
}

export function SharedByMeWorkspace() {
  const [shares, setShares] = useState<ShareSummary[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = async () => {
    try {
      const session = await getSession();
      setError(null);
      setConfigured(session.configured);
      setNeedsAuth(false);
      if (!session.configured) return;
      if (!session.user) {
        setNeedsAuth(true);
        return;
      }
      const next = await listSharesCreated();
      setShares(next);
      // Decrypt each share's title in parallel; failures keep the same
      // per-share placeholder, so behaviour is unchanged.
      const titleEntries = await Promise.all(
        next.map(async (share) => {
          try {
            const key = await loadOwnerKey(share.id);
            const title = (await decryptJson<{ title: string }>(key, share.encryptedMetadata)).title;
            return [share.id, title] as const;
          } catch {
            return [share.id, "Encrypted shared document"] as const;
          }
        })
      );
      setTitles(Object.fromEntries(titleEntries));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Shares could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, []);

  const copyLink = async (share: ShareSummary) => {
    try {
      const key = await loadOwnerRawShareKey(share.id);
      const fragment = share.accessMode === "secret-link" ? shareKeyFragment(key) : "";
      await navigator.clipboard.writeText(`${window.location.origin}/shared/${share.id}${fragment}`);
      setCopiedId(share.id);
      window.setTimeout(() => setCopiedId((current) => (current === share.id ? null : current)), 2000);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "The share link could not be copied.");
    }
  };

  const revoke = async (share: ShareSummary) => {
    if (!window.confirm("Revoke this share? New access will be denied.")) return;
    try {
      await revokeShare(share.id);
      await load();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "The share could not be revoked.");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Sharing"
        title="Shared by me"
        description="Manage encrypted copies, recipients, expiry and access history."
      />

      {!configured ? (
        <ConfigurationState />
      ) : needsAuth ? (
        <div className="flex min-h-60 flex-col items-center justify-center rounded-xl border border-line bg-panel px-6 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-panel-raised text-ink-muted">
            <LockKeyhole className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-[14px] font-semibold text-ink">Your sharing workspace</h2>
          <p className="mt-1 max-w-sm text-[13px] text-ink-secondary">
            Sign in to view and manage the encrypted shares you have created. Your local
            documents stay on this device either way.
          </p>
          <Link
            href="/login"
            className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-primary/80 bg-primary px-4 py-2 text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-primary-hover"
          >
            Sign in
          </Link>
        </div>
      ) : error ? (
        <InlineNotice tone="danger" role="alert">
          {error}
          <button type="button" className="ml-2 font-semibold underline" onClick={() => void load()}>
            Try again
          </button>
        </InlineNotice>
      ) : loading ? (
        <div className="space-y-2">
          <div className="h-16 animate-pulse rounded-xl border border-line bg-panel" />
          <div className="h-16 animate-pulse rounded-xl border border-line bg-panel" />
        </div>
      ) : shares.length === 0 ? (
        <div className="flex min-h-60 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-panel px-6 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-panel-raised text-ink-muted">
            <Share2 className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-[14px] font-semibold text-ink">No encrypted shares yet</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">
            Open a local document and choose Share to create one.
          </p>
          <Link
            href="/documents"
            className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-primary/80 bg-primary px-4 py-2 text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-primary-hover"
          >
            Open documents
          </Link>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="border-b border-line bg-panel-raised/60 px-4 py-2.5">
            <h2 className="text-[13px] font-semibold text-ink">
              Encrypted shares{" "}
              <span className="ml-1 text-[12px] font-normal tabular-nums text-ink-muted">
                {shares.length}
              </span>
            </h2>
          </div>
          <div className="divide-y divide-line-subtle">
            {shares.map((share) => (
              <ShareRow
                key={share.id}
                share={share}
                title={titles[share.id] ?? "Encrypted shared document"}
                owner
                onRevoke={() => void revoke(share)}
                onCopyLink={() => void copyLink(share)}
                copied={copiedId === share.id}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function SharedWithMeWorkspace() {
  const [shares, setShares] = useState<ShareSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const session = await getSession();
        setConfigured(session.configured);
        if (!session.configured) return;
        if (!session.user) throw new Error("Sign in to view documents shared with you.");
        setShares(await listSharesReceived());
      } catch (nextError) {
        setError(nextError instanceof Error ? nextError.message : "Shared documents could not be loaded.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Sharing"
        title="Shared with me"
        description="Recipient-restricted shares require a verified email account."
      />

      {!configured ? (
        <ConfigurationState />
      ) : error ? (
        <InlineNotice tone="danger" role="alert">
          {error}
        </InlineNotice>
      ) : loading ? (
        <div className="h-16 animate-pulse rounded-xl border border-line bg-panel" />
      ) : shares.length === 0 ? (
        <div className="flex min-h-60 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-panel px-6 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-panel-raised text-ink-muted">
            <Inbox className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-[14px] font-semibold text-ink">No shared documents</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">
            Invitations accepted by this verified account will appear here.
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="divide-y divide-line-subtle">
            {shares.map((share) => (
              <ShareRow key={share.id} share={share} title="Encrypted shared document" owner={false} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
