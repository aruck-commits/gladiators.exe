"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, Folder, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { Modal } from "@/components/ui/Modal";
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
      const [allDocuments, allFolders] = await Promise.all([service.listDocuments({ includeDeleted: true }), service.listFolders({ includeDeleted: true })]);
      setDocuments(allDocuments.filter((item) => item.deletedAt));
      setFolders(allFolders.filter((item) => item.deletedAt));
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not load Trash."));
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const restoreDocument = async (document: DocumentRecord) => {
    try { await service.restoreDocument(document.id, document.revision); await load(); } catch (nextError) { setError(getDocumentErrorMessage(nextError, "Could not restore the document.")); }
  };
  const restoreFolder = async (folder: FolderRecord) => {
    try { await service.restoreFolder(folder.id, folder.revision); await load(); } catch (nextError) { setError(getDocumentErrorMessage(nextError, "Could not restore the folder.")); }
  };
  const permanentlyDelete = async () => {
    if (!pendingDelete) return;
    try {
      if (pendingDelete.type === "document") await service.permanentlyDeleteDocument(pendingDelete.item.id);
      else await service.permanentlyDeleteFolder(pendingDelete.item.id);
      setPendingDelete(null);
      await load();
    } catch (nextError) { setError(getDocumentErrorMessage(nextError, "Could not permanently delete that item.")); }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="border-b border-line pb-5"><p className="text-[13px] font-medium text-ink-secondary">Storage</p><h1 className="mt-1 text-[24px] font-semibold leading-8 text-ink">Trash</h1><p className="mt-1 text-sm text-ink-secondary">Restore local documents and folders or permanently remove them from this device.</p></div>
      {error && <div className="mt-4"><InlineNotice tone="danger" role="alert">{error}<button type="button" className="ml-2 font-semibold underline" onClick={() => void load()}>Retry</button></InlineNotice></div>}
      {loading ? <div className="mt-5 space-y-2"><div className="h-14 animate-pulse rounded-md border border-line bg-panel" /><div className="h-14 animate-pulse rounded-md border border-line bg-panel" /></div> : documents.length === 0 && folders.length === 0 ? <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-md border border-dashed border-line bg-panel px-6 text-center"><Trash2 className="size-8 text-ink-muted" aria-hidden="true" /><h2 className="mt-3 text-sm font-semibold text-ink">Trash is empty</h2><p className="mt-1 text-sm text-ink-secondary">Deleted documents and folders will appear here.</p></div> : <div className="mt-5 space-y-5">
        {documents.length > 0 && <section className="rounded-md border border-line bg-panel"><div className="border-b border-line px-4 py-3"><h2 className="text-sm font-semibold text-ink">Documents <span className="ml-1 text-xs font-normal text-ink-muted">{documents.length}</span></h2></div><div className="divide-y divide-line">{documents.map((document) => <div key={document.id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-panel-hover/50"><FileText className="size-4 text-danger" aria-hidden="true" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-ink">{document.title}</p><p className="mt-1 text-xs text-ink-muted">Deleted {formatDocumentDate(document.deletedAt ?? document.updatedAt)} · {document.fileType}</p></div><StatusBadge tone="danger">Trashed</StatusBadge><Button variant="secondary" onClick={() => void restoreDocument(document)} leadingIcon={<RotateCcw className="size-4" aria-hidden="true" />}>Restore</Button><Button variant="danger-ghost" onClick={() => setPendingDelete({ type: "document", item: document })} leadingIcon={<Trash2 className="size-4" aria-hidden="true" />}>Delete forever</Button></div>)}</div></section>}
        {folders.length > 0 && <section className="rounded-md border border-line bg-panel"><div className="border-b border-line px-4 py-3"><h2 className="text-sm font-semibold text-ink">Folders <span className="ml-1 text-xs font-normal text-ink-muted">{folders.length}</span></h2></div><div className="divide-y divide-line">{folders.map((folder) => <div key={folder.id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-panel-hover/50"><Folder className="size-4 text-warning" aria-hidden="true" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-ink">{folder.name}</p><p className="mt-1 text-xs text-ink-muted">Deleted {formatDocumentDate(folder.deletedAt ?? folder.updatedAt)}</p></div><StatusBadge tone="danger">Trashed</StatusBadge><Button variant="secondary" onClick={() => void restoreFolder(folder)} leadingIcon={<RotateCcw className="size-4" aria-hidden="true" />}>Restore</Button><Button variant="danger-ghost" onClick={() => setPendingDelete({ type: "folder", item: folder })} leadingIcon={<Trash2 className="size-4" aria-hidden="true" />}>Delete forever</Button></div>)}</div></section>}
      </div>}
      <Modal open={pendingDelete !== null} title="Delete permanently?" onClose={() => setPendingDelete(null)}><p className="text-sm leading-6 text-ink-secondary">This permanently removes the selected {pendingDelete?.type ?? "item"} from this device. This cannot be undone.</p><div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => setPendingDelete(null)}>Cancel</Button><Button variant="danger-ghost" onClick={() => void permanentlyDelete()}>Delete forever</Button></div></Modal>
    </div>
  );
}
