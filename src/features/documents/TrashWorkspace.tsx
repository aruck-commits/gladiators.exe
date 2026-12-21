"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, Folder, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { DocumentRecord, FolderRecord } from "@/lib/document-service";
import { formatDocumentDate, getDocumentErrorMessage, getDocumentService } from "./documentService";

type PendingDelete = { type: "document"; item: DocumentRecord } | { type: "folder"; item: FolderRecord } | null;

export function TrashWorkspace() {
  const service = getDocumentService();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allDocuments, allFolders] = await Promise.all([
        service.listDocuments({ includeDeleted: true }),
        service.listFolders({ includeDeleted: true }),
      ]);
      setDocuments(allDocuments.filter((item) => item.deletedAt));
      setFolders(allFolders.filter((item) => item.deletedAt));
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not load Trash."));
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const restoreDocument = async (document: DocumentRecord) => {
    try {
      await service.restoreDocument(document.id, document.revision);
      await load();
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not restore the document."));
    }
  };
  const restoreFolder = async (folder: FolderRecord) => {
    try {
      await service.restoreFolder(folder.id, folder.revision);
      await load();
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not restore the folder."));
    }
  };
  const permanentlyDelete = async () => {
    if (!pendingDelete) return;
    try {
      if (pendingDelete.type === "document") await service.permanentlyDeleteDocument(pendingDelete.item.id);
      else await service.permanentlyDeleteFolder(pendingDelete.item.id);
      setPendingDelete(null);
      await load();
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not permanently delete that item."));
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Storage"
        title="Trash"
        description="Restore local documents and folders or permanently remove them from this device."
      />

      {error && (
        <InlineNotice tone="danger" role="alert">
          {error}
          <button type="button" className="ml-2 font-semibold underline" onClick={() => void load()}>
            Retry
          </button>
        </InlineNotice>
      )}

      {loading ? (
        <div className="space-y-2">
          <div className="h-14 animate-pulse rounded-xl border border-line bg-panel" />
          <div className="h-14 animate-pulse rounded-xl border border-line bg-panel" />
        </div>
      ) : documents.length === 0 && folders.length === 0 ? (
        <div className="flex min-h-60 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-panel px-6 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-panel-raised text-ink-muted">
            <Trash2 className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-[14px] font-semibold text-ink">Trash is empty</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">
            Deleted documents and folders will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {documents.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-line bg-panel">
              <div className="border-b border-line bg-panel-raised/60 px-4 py-2.5">
                <h2 className="text-[13px] font-semibold text-ink">
                  Documents <span className="ml-1 text-[12px] font-normal tabular-nums text-ink-muted">{documents.length}</span>
                </h2>
              </div>
              <div className="divide-y divide-line-subtle">
                {documents.map((document) => (
                  <div key={document.id} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-panel-hover/60">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-danger/30 bg-danger-soft text-danger">
                      <FileText className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">{document.title}</p>
                      <p className="mt-0.5 text-[12px] tabular-nums text-ink-muted">
                        Deleted {formatDocumentDate(document.deletedAt ?? document.updatedAt)} · {document.fileType}
                      </p>
                    </div>
                    <StatusBadge tone="danger">Trashed</StatusBadge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void restoreDocument(document)}
                      leadingIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
                    >
                      Restore
                    </Button>
                    <Button
                      variant="danger-ghost"
                      size="sm"
                      onClick={() => setPendingDelete({ type: "document", item: document })}
                      leadingIcon={<Trash2 className="size-3.5" aria-hidden="true" />}
                    >
                      Delete forever
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {folders.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-line bg-panel">
              <div className="border-b border-line bg-panel-raised/60 px-4 py-2.5">
                <h2 className="text-[13px] font-semibold text-ink">
                  Folders <span className="ml-1 text-[12px] font-normal tabular-nums text-ink-muted">{folders.length}</span>
                </h2>
              </div>
              <div className="divide-y divide-line-subtle">
                {folders.map((folder) => (
                  <div key={folder.id} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-panel-hover/60">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-warning/30 bg-warning-soft text-warning">
                      <Folder className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">{folder.name}</p>
                      <p className="mt-0.5 text-[12px] tabular-nums text-ink-muted">
                        Deleted {formatDocumentDate(folder.deletedAt ?? folder.updatedAt)}
                      </p>
                    </div>
                    <StatusBadge tone="danger">Trashed</StatusBadge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void restoreFolder(folder)}
                      leadingIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
                    >
                      Restore
                    </Button>
                    <Button
                      variant="danger-ghost"
                      size="sm"
                      onClick={() => setPendingDelete({ type: "folder", item: folder })}
                      leadingIcon={<Trash2 className="size-3.5" aria-hidden="true" />}
                    >
                      Delete forever
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <Modal open={pendingDelete !== null} title="Delete permanently?" onClose={() => setPendingDelete(null)}>
        <p className="text-[13px] leading-6 text-ink-secondary">
          This permanently removes the selected {pendingDelete?.type ?? "item"} from this device.
          This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPendingDelete(null)}>
            Cancel
          </Button>
          <Button variant="danger-ghost" onClick={() => void permanentlyDelete()}>
            Delete forever
          </Button>
        </div>
      </Modal>
    </div>
  );
}
