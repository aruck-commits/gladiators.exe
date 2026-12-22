"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSettingsService } from "@/lib/settings";
import {
  FilePlus2,
  FileText,
  FolderPlus,
  Grid2X2,
  List,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FolderGlyph, type FolderColor } from "@/components/ui/FolderGlyph";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { DocumentFileType, DocumentRecord, FolderRecord } from "@/lib/document-service";
import { formatDocumentDate, getDocumentErrorMessage, getDocumentService } from "./documentService";

type ViewMode = "list" | "grid";
type FolderFilter = string | null | "all";

function SkeletonRows() {
  return (
    <div className="space-y-2" aria-label="Loading documents">
      <div className="h-14 animate-pulse rounded-xl border border-line bg-panel" />
      <div className="h-14 animate-pulse rounded-xl border border-line bg-panel" />
      <div className="h-14 animate-pulse rounded-xl border border-line bg-panel" />
    </div>
  );
}

function DocumentIcon({ fileType }: { fileType: DocumentFileType }) {
  const tone =
    fileType === "MD"
      ? "border-info/30 bg-primary-soft text-info"
      : "border-primary/30 bg-primary-soft/70 text-focus-ring";
  return (
    <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${tone}`}>
      <FileText className="size-4" aria-hidden="true" />
      <span className="sr-only">{fileType}</span>
    </span>
  );
}

const fieldClass =
  "h-9 rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink hover:border-line-strong";

const folderColors: FolderColor[] = ["amber", "blue", "teal", "red"];

export function DocumentsWorkspace() {
  const router = useRouter();
  const service = getDocumentService();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    // Default view follows the user's Workspace preference when available.
    try {
      return getSettingsService().get().documentsDefaultView;
    } catch {
      return "list";
    }
  });
  const firstLoad = useRef(true);
  const [folderFilter, setFolderFilter] = useState<FolderFilter>("all");
  const [fileType, setFileType] = useState<"ALL" | DocumentFileType>("ALL");
  const [dateFilter, setDateFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [folderDialog, setFolderDialog] = useState<{ mode: "create" | "rename"; folder?: FolderRecord } | null>(null);
  const [folderName, setFolderName] = useState("");
  const [deleteFolder, setDeleteFolder] = useState<FolderRecord | null>(null);
  const [libraryCounts, setLibraryCounts] = useState({ total: 0, unfiled: 0, byFolder: {} as Record<string, number> });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const days = dateFilter === "all" ? undefined : Number(dateFilter);
      const dateFrom = days === undefined ? undefined : new Date(Date.now() - days * 86_400_000).toISOString();
      const [nextDocuments, nextFolders, library] = await Promise.all([
        service.listDocuments({
          search,
          fileType: fileType === "ALL" ? undefined : fileType,
          folderId: folderFilter === "all" ? undefined : folderFilter,
          dateField: "updatedAt",
          dateFrom,
        }),
        service.listFolders(),
        service.listDocuments(),
      ]);
      const byFolder: Record<string, number> = {};
      let unfiled = 0;
      for (const item of library) {
        if (!item.folderId) unfiled += 1;
        else byFolder[item.folderId] = (byFolder[item.folderId] ?? 0) + 1;
      }
      setDocuments(nextDocuments);
      setFolders(nextFolders);
      setLibraryCounts({ total: library.length, unfiled, byFolder });
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not load your documents."));
    } finally {
      setLoading(false);
    }
  }, [dateFilter, fileType, folderFilter, search, service]);

  useEffect(() => {
    // The first load runs immediately; later reloads (search typing, filters)
    // are debounced so each keystroke does not re-read the whole library.
    const delay = firstLoad.current ? 0 : 250;
    firstLoad.current = false;
    const timer = window.setTimeout(() => {
      void load();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [load]);

  const createDocument = async () => {
    setBusy(true);
    setError(null);
    try {
      const document = await service.createDocument({
        title: "Untitled document",
        content: "",
        fileType: "MD",
        folderId: folderFilter === "all" ? null : folderFilter,
      });
      router.push(`/documents/${document.id}`);
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not create the document."));
      setBusy(false);
    }
  };

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        await service.importDocument(file);
      }
      setNotice(`${files.length} document${files.length === 1 ? "" : "s"} imported locally.`);
      await load();
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not import the selected file."));
    } finally {
      setBusy(false);
      if (uploadRef.current) uploadRef.current.value = "";
    }
  };

  const saveFolder = async () => {
    if (!folderName.trim()) return;
    setBusy(true);
    try {
      if (folderDialog?.mode === "rename" && folderDialog.folder) {
        await service.renameFolder(folderDialog.folder.id, folderName, folderDialog.folder.revision);
      } else {
        await service.createFolder(folderName);
      }
      setFolderDialog(null);
      setFolderName("");
      await load();
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not save the folder."));
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteFolder = async () => {
    if (!deleteFolder) return;
    setBusy(true);
    try {
      await service.deleteFolder(deleteFolder.id, deleteFolder.revision);
      if (folderFilter === deleteFolder.id) setFolderFilter("all");
      setDeleteFolder(null);
      await load();
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not move the folder to Trash."));
    } finally {
      setBusy(false);
    }
  };

  const moveDocument = async (document: DocumentRecord, nextFolderId: string) => {
    try {
      const saved = await service.moveDocument(document.id, nextFolderId || null, document.revision);
      setDocuments((current) => current.map((item) => (item.id === saved.id ? saved : item)));
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not move the document."));
    }
  };

  const trashDocument = async (document: DocumentRecord) => {
    try {
      await service.deleteDocument(document.id, document.revision);
      setDocuments((current) => current.filter((item) => item.id !== document.id));
      setNotice("Document moved to Trash.");
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not move the document to Trash."));
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Workspace"
        title="Documents"
        description="Local TXT and Markdown files stored on this device."
        actions={
          <>
            <input
              ref={uploadRef}
              type="file"
              accept=".txt,.md,.markdown,text/plain,text/markdown"
              multiple
              className="sr-only"
              onChange={(event) => void importFiles(event.target.files)}
            />
            <Button
              variant="secondary"
              leadingIcon={<Upload className="size-4" aria-hidden="true" />}
              onClick={() => uploadRef.current?.click()}
              disabled={busy}
            >
              Import
            </Button>
            <Button
              variant="primary"
              leadingIcon={<FilePlus2 className="size-4" aria-hidden="true" />}
              onClick={() => void createDocument()}
              disabled={busy}
            >
              New document
            </Button>
          </>
        }
      />

      {error && (
        <InlineNotice tone="danger" role="alert">
          {error}
          <button type="button" className="ml-2 font-semibold underline" onClick={() => void load()}>
            Retry
          </button>
        </InlineNotice>
      )}
      {notice && (
        <InlineNotice tone="success" role="status">
          {notice}
          <button type="button" className="ml-2 font-semibold underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </InlineNotice>
      )}

      <section aria-label="Document folders">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-[13px] font-semibold text-ink">Folders</h2>
            <span className="rounded-md border border-line bg-panel px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-ink-muted">
              {folders.length + 2}
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Create folder"
            leadingIcon={<FolderPlus className="size-3.5" aria-hidden="true" />}
            onClick={() => {
              setFolderName("");
              setFolderDialog({ mode: "create" });
            }}
          >
            New folder
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          <button
            type="button"
            onClick={() => setFolderFilter("all")}
            className={`group flex flex-col rounded-xl border p-3.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] ${
              folderFilter === "all"
                ? "border-primary/70 bg-primary-soft/75"
                : "border-line bg-panel hover:border-line-strong hover:bg-panel-raised"
            }`}
          >
            <div className="flex h-12 items-center justify-center rounded-lg bg-sidebar-bg/70">
              <FolderGlyph color="blue" className="h-9 w-11" />
            </div>
            <span className="mt-3 truncate text-[13px] font-medium text-ink">All documents</span>
            <span className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
              {libraryCounts.total} {libraryCounts.total === 1 ? "file" : "files"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFolderFilter(null)}
            className={`group flex flex-col rounded-xl border p-3.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] ${
              folderFilter === null
                ? "border-primary/70 bg-primary-soft/75"
                : "border-line bg-panel hover:border-line-strong hover:bg-panel-raised"
            }`}
          >
            <div className="flex h-12 items-center justify-center rounded-lg bg-sidebar-bg/70">
              <FolderGlyph color="slate" className="h-9 w-11" />
            </div>
            <span className="mt-3 truncate text-[13px] font-medium text-ink">Unfiled</span>
            <span className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
              {libraryCounts.unfiled} {libraryCounts.unfiled === 1 ? "file" : "files"}
            </span>
          </button>

          {folders.map((folder, index) => (
            <div
              key={folder.id}
              className={`group relative flex flex-col rounded-xl border p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] ${
                folderFilter === folder.id
                  ? "border-primary/70 bg-primary-soft/75"
                  : "border-line bg-panel hover:border-line-strong hover:bg-panel-raised"
              }`}
            >
              <div className="absolute right-2 top-2 z-10 flex gap-0.5 opacity-80 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <button
                  type="button"
                  aria-label={`Folder actions for ${folder.name}`}
                  className="rounded-md border border-line bg-panel-raised/95 p-1 text-ink-muted hover:text-ink"
                  onClick={() => {
                    setFolderName(folder.name);
                    setFolderDialog({ mode: "rename", folder });
                  }}
                >
                  <Pencil className="size-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete folder ${folder.name}`}
                  className="rounded-md border border-line bg-panel-raised/95 p-1 text-ink-muted hover:border-danger/40 hover:bg-danger-soft hover:text-danger"
                  onClick={() => setDeleteFolder(folder)}
                >
                  <Trash2 className="size-3" aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setFolderFilter(folder.id)}
                className="flex flex-col text-left"
              >
                <div className="flex h-12 items-center justify-center rounded-lg bg-sidebar-bg/70">
                  <FolderGlyph color={folderColors[index % folderColors.length]} className="h-9 w-11" />
                </div>
                <span className="mt-3 block truncate text-[13px] font-medium text-ink">{folder.name}</span>
                <span className="mt-0.5 block text-[11px] tabular-nums text-ink-muted">
                  {libraryCounts.byFolder[folder.id] ?? 0}{" "}
                  {(libraryCounts.byFolder[folder.id] ?? 0) === 1 ? "file" : "files"}
                </span>
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="min-w-0 space-y-3">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search documents by title</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by title…"
              className="h-9 w-full rounded-lg border border-line bg-sidebar-bg pl-9 pr-3 text-[13px] text-ink placeholder:text-ink-muted hover:border-line-strong"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="file-type-filter">
              File type
            </label>
            <select
              id="file-type-filter"
              value={fileType}
              onChange={(event) => setFileType(event.target.value as "ALL" | DocumentFileType)}
              className={fieldClass}
            >
              <option value="ALL">All types</option>
              <option value="TXT">TXT</option>
              <option value="MD">Markdown</option>
            </select>
            <label className="sr-only" htmlFor="date-filter">
              Modified date
            </label>
            <select
              id="date-filter"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              className={fieldClass}
            >
              <option value="all">Any date</option>
              <option value="1">Today</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
            <div
              className="flex h-9 items-center rounded-lg border border-line bg-sidebar-bg p-0.5"
              aria-label="Document view"
            >
              <button
                type="button"
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`rounded-md p-1.5 ${
                  viewMode === "list"
                    ? "bg-panel-raised text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <List className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={`rounded-md p-1.5 ${
                  viewMode === "grid"
                    ? "bg-panel-raised text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Grid2X2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[12px] text-ink-muted">
          <span className="tabular-nums">
            {documents.length} {documents.length === 1 ? "document" : "documents"}
          </span>
          <span>Sorted by recently modified</span>
        </div>

        <div aria-live="polite">
          {loading ? (
            <SkeletonRows />
          ) : documents.length === 0 ? (
            <div className="flex min-h-60 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-panel px-6 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-panel-raised text-ink-muted">
                <FileText className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-3 text-[14px] font-semibold text-ink">No documents here</h2>
              <p className="mt-1 max-w-sm text-[13px] text-ink-secondary">
                Create a local document or import a TXT/Markdown file to get started.
              </p>
              <Button
                variant="secondary"
                className="mt-4"
                onClick={() => void createDocument()}
                leadingIcon={<FilePlus2 className="size-4" aria-hidden="true" />}
              >
                Create document
              </Button>
            </div>
          ) : viewMode === "list" ? (
            <div className="overflow-x-auto rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
              <table className="w-full min-w-[680px] text-left">
                <thead className="border-b border-line bg-panel-raised/60 text-[12px] text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Name</th>
                    <th className="px-4 py-2.5 font-medium">Folder</th>
                    <th className="px-4 py-2.5 font-medium">Modified</th>
                    <th className="px-4 py-2.5 font-medium">Type</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {documents.map((document) => (
                    <tr key={document.id} className="group hover:bg-panel-hover/70">
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/documents/${document.id}`}
                          className="flex min-w-0 items-center gap-3 text-[13px] font-medium text-ink hover:text-focus-ring"
                        >
                          <DocumentIcon fileType={document.fileType} />
                          <span className="truncate">{document.title}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-[13px] text-ink-secondary">
                        {folders.find((folder) => folder.id === document.folderId)?.name ?? "Unfiled"}
                      </td>
                      <td className="px-4 py-2.5 text-[12.5px] tabular-nums text-ink-secondary">
                        {formatDocumentDate(document.updatedAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge tone={document.fileType === "MD" ? "primary" : "neutral"}>
                          {document.fileType}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <label className="sr-only" htmlFor={`move-${document.id}`}>
                            Move {document.title}
                          </label>
                          <select
                            id={`move-${document.id}`}
                            value={document.folderId ?? ""}
                            onChange={(event) => void moveDocument(document, event.target.value)}
                            className="max-w-32 rounded-lg border border-line-subtle bg-sidebar-bg px-2 py-1 text-[12px] text-ink-secondary hover:border-line hover:text-ink"
                          >
                            <option value="">Unfiled</option>
                            {folders.map((folder) => (
                              <option key={folder.id} value={folder.id}>
                                {folder.name}
                              </option>
                            ))}
                          </select>
                          <Link
                            href={`/documents/${document.id}`}
                            aria-label={`Open ${document.title}`}
                            className="rounded-lg p-1.5 text-ink-muted hover:bg-panel-raised hover:text-ink"
                          >
                            <MoreHorizontal className="size-4" aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            aria-label={`Move ${document.title} to Trash`}
                            onClick={() => void trashDocument(document)}
                            className="rounded-lg p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {documents.map((document) => (
                <article
                  key={document.id}
                  className="group flex flex-col rounded-xl border border-line bg-panel p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] hover:border-line-strong hover:bg-panel-raised"
                >
                  <div className="flex items-start justify-between gap-3">
                    <DocumentIcon fileType={document.fileType} />
                    <button
                      type="button"
                      aria-label={`Move ${document.title} to Trash`}
                      onClick={() => void trashDocument(document)}
                      className="rounded-lg p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  <Link href={`/documents/${document.id}`} className="mt-3.5 block flex-1">
                    <h2 className="truncate text-[14px] font-semibold text-ink group-hover:text-focus-ring">
                      {document.title}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-5 text-ink-secondary">
                      {document.content || "Empty document"}
                    </p>
                  </Link>
                  <div className="mt-4 flex items-center justify-between border-t border-line-subtle pt-3 text-[11.5px] text-ink-muted">
                    <span className="tabular-nums">{formatDocumentDate(document.updatedAt)}</span>
                    <StatusBadge tone={document.fileType === "MD" ? "primary" : "neutral"}>
                      {document.fileType}
                    </StatusBadge>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <Modal
        open={folderDialog !== null}
        title={folderDialog?.mode === "rename" ? "Rename folder" : "Create folder"}
        onClose={() => setFolderDialog(null)}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveFolder();
          }}
          className="space-y-4"
        >
          <label className="block text-[13px] font-medium text-ink" htmlFor="folder-name">
            Folder name
            <input
              id="folder-name"
              autoFocus
              value={folderName}
              onChange={(event) => setFolderName(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink placeholder:text-ink-muted"
              placeholder="e.g. College"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFolderDialog(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={busy || !folderName.trim()}>
              {folderDialog?.mode === "rename" ? "Save name" : "Create folder"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteFolder !== null}
        title="Move folder to Trash?"
        onClose={() => setDeleteFolder(null)}
      >
        <p className="text-[13px] leading-6 text-ink-secondary">
          “{deleteFolder?.name}” will be removed from the active folder list. Documents stay on
          this device and can be restored with the folder.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteFolder(null)}>
            Cancel
          </Button>
          <Button variant="danger-ghost" onClick={() => void confirmDeleteFolder()} disabled={busy}>
            Move to Trash
          </Button>
        </div>
      </Modal>
    </div>
  );
}
