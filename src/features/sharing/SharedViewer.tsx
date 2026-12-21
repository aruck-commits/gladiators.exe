"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Download, Eye, FileText, LockKeyhole, MessageSquare, Save, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { decryptJson, encryptJson, importWorkingDataKey } from "@/lib/vault";
import { sharingRequest } from "@/lib/sharing/client";
import {
  buildWatermark,
  decryptShareSnapshot,
  encryptEditedShareSnapshot,
  extractShareKeyFromFragment,
  unwrapShareKeyFromPassword,
} from "@/lib/sharing/share-crypto";
import type { EncryptedShareObject, SharedAccess, ShareSnapshot } from "@/lib/sharing/types";

interface CommentView {
  id: string;
  text: string;
  authorLabel: string | null;
  createdAt: string;
}

export function SharedViewer({ shareId }: { shareId: string }) {
  const [access, setAccess] = useState<SharedAccess | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [snapshot, setSnapshot] = useState<ShareSnapshot | null>(null);
  const [comments, setComments] = useState<CommentView[]>([]);
  const [password, setPassword] = useState("");
  const [comment, setComment] = useState("");
  const [stage, setStage] = useState<"loading" | "password" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const openWithKey = async (nextKey: CryptoKey, nextAccess: SharedAccess) => {
    const decrypted = await decryptShareSnapshot(
      shareId,
      nextKey,
      nextAccess.encryptedObject as EncryptedShareObject
    );
    setKey(nextKey);
    setSnapshot(decrypted);
    setDraft(decrypted.content);
    setStage("ready");
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    if (["OWNER", "COMMENTER", "EDITOR"].includes(nextAccess.permission)) {
      const response = await sharingRequest<{
        comments: Array<{
          id: string;
          encrypted_content: import("@/lib/vault").EncryptedPayload;
          author_label: string | null;
          created_at: string;
        }>;
      }>(`/api/shares/${shareId}/comments`);
      const decryptedComments = await Promise.all(
        response.comments.map(async (item) => ({
          id: item.id,
          text: (await decryptJson<{ text: string }>(nextKey, item.encrypted_content)).text,
          authorLabel: item.author_label,
          createdAt: item.created_at,
        }))
      );
      setComments(decryptedComments);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const nextAccess = await sharingRequest<SharedAccess>(`/api/shares/${shareId}/access`, {
          method: "POST",
          body: "{}",
        });
        if (cancelled) return;
        setAccess(nextAccess);
        if (nextAccess.passwordWrapper) {
          setStage("password");
          return;
        }
        const rawKey = extractShareKeyFromFragment(window.location.hash);
        if (!rawKey) {
          throw new Error(
            "This link is missing its share key. Open the complete link you received from the owner, including the #key=… part, or ask for a password-protected share."
          );
        }
        await openWithKey(await importWorkingDataKey(rawKey), nextAccess);
        await sharingRequest(`/api/shares/${shareId}/event`, {
          method: "POST",
          body: JSON.stringify({ eventType: "recipient_viewed" }),
        });
      } catch (nextError) {
        if (!cancelled) {
          setError(nextError instanceof Error ? nextError.message : "This share could not be opened.");
          setStage("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // The share ID is the only route input; the key remains in memory after fragment extraction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareId]);

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!access?.passwordWrapper) return;
    setBusy(true);
    setError(null);
    try {
      await openWithKey(
        await unwrapShareKeyFromPassword(shareId, access.passwordWrapper, password),
        access
      );
      await sharingRequest(`/api/shares/${shareId}/event`, {
        method: "POST",
        body: JSON.stringify({ eventType: "recipient_viewed" }),
      });
      setPassword("");
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "The share password is incorrect.");
    } finally {
      setBusy(false);
    }
  };

  const canComment = access ? ["OWNER", "COMMENTER", "EDITOR"].includes(access.permission) : false;
  const canEdit = access?.permission === "OWNER" || access?.permission === "EDITOR";
  const canDownload = access?.permission === "OWNER" || access?.permission === "DOWNLOADER";
  const watermark = useMemo(
    () => (access?.watermark ? buildWatermark(access.recipientEmail, access.classification ?? undefined) : ""),
    [access]
  );

  const saveEdit = async () => {
    if (!key || !snapshot || !access) return;
    setBusy(true);
    setError(null);
    try {
      const nextSnapshot = {
        ...snapshot,
        content: draft,
        revision: access.share.revision + 1,
        documentVersion: access.share.revision + 1,
      };
      const encryptedObject = await encryptEditedShareSnapshot(shareId, key, nextSnapshot);
      await sharingRequest(`/api/shares/${shareId}/content`, {
        method: "PUT",
        body: JSON.stringify({ encryptedObject, expectedRevision: access.share.revision }),
      });
      setSnapshot(nextSnapshot);
      setAccess({ ...access, share: { ...access.share, revision: access.share.revision + 1 } });
      setNotice("Encrypted revision saved.");
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "The shared revision could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const addComment = async () => {
    if (!key || !comment.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const id = crypto.randomUUID().replace(/-/g, "");
      const encryptedContent = await encryptJson(
        key,
        { text: comment.trim() },
        `dpriv:share:${shareId}:comment:${id}:1`
      );
      await sharingRequest(`/api/shares/${shareId}/comments`, {
        method: "POST",
        body: JSON.stringify({ id, encryptedContent }),
      });
      setComments((current) => [
        ...current,
        { id, text: comment.trim(), authorLabel: access?.recipientEmail ?? null, createdAt: new Date().toISOString() },
      ]);
      setComment("");
      setNotice("Encrypted comment added.");
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "The comment could not be added.");
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    if (!snapshot) return;
    const blob = new Blob([snapshot.content], { type: snapshot.contentType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${snapshot.title.replace(/[<>:"/\\|?*]/gu, "_") || "shared-document"}.${
      snapshot.fileType === "MD" ? "md" : "txt"
    }`;
    anchor.click();
    URL.revokeObjectURL(url);
    void sharingRequest(`/api/shares/${shareId}/event`, {
      method: "POST",
      body: JSON.stringify({ eventType: "recipient_downloaded" }),
    });
  };

  if (stage === "loading") {
    return (
      <div className="mx-auto max-w-6xl">
        <div
          className="h-44 animate-pulse rounded-xl border border-line bg-panel"
          aria-label="Validating shared document"
        />
      </div>
    );
  }
  if (stage === "error") {
    return (
      <div className="mx-auto max-w-xl py-6">
        <InlineNotice tone="danger" role="alert">
          {error ?? "This share could not be opened."}
        </InlineNotice>
      </div>
    );
  }
  if (stage === "password") {
    return (
      <div className="mx-auto max-w-md py-6">
        <div className="rounded-xl border border-line bg-panel p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <span className="flex size-10 items-center justify-center rounded-xl border border-primary/35 bg-primary-soft text-focus-ring">
            <LockKeyhole className="size-4" aria-hidden="true" />
          </span>
          <h1 className="mt-3 text-[20px] font-semibold tracking-[-0.015em] text-ink">
            Password-protected share
          </h1>
          <p className="mt-1.5 text-[13px] leading-5 text-ink-secondary">
            The share key is wrapped with a password. The password is checked locally and never sent
            to DPRIV or Supabase.
          </p>
          {error && (
            <div className="mt-4">
              <InlineNotice tone="danger" role="alert">
                {error}
              </InlineNotice>
            </div>
          )}
          <form onSubmit={(event) => void submitPassword(event)} className="mt-5 space-y-4">
            <label htmlFor="share-view-password" className="block text-[13px] font-medium text-ink">
              Share password
              <input
                id="share-view-password"
                type="password"
                autoComplete="off"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink hover:border-line-strong"
              />
            </label>
            <Button type="submit" variant="primary" className="w-full" disabled={busy || !password}>
              Decrypt share
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        eyebrow="Shared document"
        title={snapshot?.title ?? "Shared document"}
        description={`Permission: ${access?.permission}`}
        badge={<StatusBadge tone="primary">{access?.permission}</StatusBadge>}
        actions={
          <>
            {canDownload && (
              <Button
                variant="secondary"
                size="sm"
                onClick={download}
                leadingIcon={<Download className="size-3.5" aria-hidden="true" />}
              >
                Download
              </Button>
            )}
            {canEdit && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void saveEdit()}
                disabled={busy}
                leadingIcon={<Save className="size-3.5" aria-hidden="true" />}
              >
                Save encrypted revision
              </Button>
            )}
          </>
        }
      />

      {error && (
        <InlineNotice tone="danger" role="alert">
          {error}
        </InlineNotice>
      )}
      {notice && (
        <InlineNotice tone="success" role="status">
          {notice}
        </InlineNotice>
      )}

      <section className="relative overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
        <div
          className="pointer-events-none absolute inset-0 grid grid-cols-2 grid-rows-4 place-items-center overflow-hidden opacity-[0.09]"
          aria-hidden="true"
        >
          {watermark &&
            Array.from({ length: 8 }, (_, index) => (
              <span
                key={index}
                className="rotate-[-18deg] whitespace-nowrap text-sm font-medium text-primary"
              >
                {watermark}
              </span>
            ))}
        </div>
        {canEdit ? (
          <textarea
            aria-label="Shared document content"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="relative min-h-[540px] w-full resize-y bg-transparent px-6 py-5 font-mono text-[13.5px] leading-6 text-ink outline-none"
          />
        ) : (
          <pre
            aria-label="Shared document content"
            className="relative min-h-[540px] whitespace-pre-wrap px-6 py-5 font-mono text-[13.5px] leading-6 text-ink"
          >
            {snapshot?.content}
          </pre>
        )}
        <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle bg-sidebar-bg/50 px-4 py-2 text-[11.5px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="size-3.5" aria-hidden="true" />
            Decrypted only in this browser
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <FileText className="size-3.5" aria-hidden="true" />
            {snapshot?.fileType === "MD" ? "Markdown" : "Text"} · Revision {access?.share.revision}
          </span>
        </div>
      </section>

      {!canEdit && !canDownload && (
        <p className="flex items-start gap-2 text-[12px] leading-5 text-ink-muted">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden="true" />
          Viewer access has no native download button. Content can still be copied or captured
          outside the browser; watermarks help discourage this, though they cannot prevent it.
        </p>
      )}

      {canComment && (
        <section className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="flex items-center gap-2 border-b border-line bg-panel-raised/60 px-4 py-2.5">
            <MessageSquare className="size-4 text-primary" aria-hidden="true" />
            <h2 className="text-[13px] font-semibold text-ink">Encrypted comments</h2>
          </div>
          <div className="divide-y divide-line-subtle">
            {comments.length === 0 ? (
              <p className="px-4 py-4 text-[13px] text-ink-secondary">No comments yet.</p>
            ) : (
              comments.map((item) => (
                <div key={item.id} className="px-4 py-3">
                  <p className="text-[13px] text-ink">{item.text}</p>
                  <p className="mt-0.5 text-[11.5px] tabular-nums text-ink-muted">
                    {item.authorLabel ?? "Recipient"} · {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
          <div className="border-t border-line-subtle bg-sidebar-bg/40 p-4">
            <label htmlFor="share-comment" className="sr-only">
              Add encrypted comment
            </label>
            <textarea
              id="share-comment"
              rows={2}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Add a comment"
              className="w-full rounded-lg border border-line bg-sidebar-bg px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted"
            />
            <Button
              className="mt-2.5"
              variant="secondary"
              size="sm"
              onClick={() => void addComment()}
              disabled={busy || !comment.trim()}
            >
              Add comment
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
