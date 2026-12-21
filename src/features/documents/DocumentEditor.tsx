"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bold,
  Check,
  ChevronRight,
  Clock3,
  Download,
  File,
  FileCode,
  FileJson,
  FileText,
  Heading2,
  History,
  Italic,
  Link2,
  List,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  SquareDashed,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { Modal } from "@/components/ui/Modal";
import type { DocumentRecord, DocumentVersion, ExportFormat } from "@/lib/document-service";
import { formatDocumentDate, getDocumentErrorMessage, getDocumentService } from "./documentService";
import { ShareDialog } from "@/features/sharing/ShareDialog";

type SaveState = "loading" | "saved" | "saving" | "error";

function renderMarkdownPreview(content: string) {
  return content.split("\n").map((line, index) => {
    const key = `${index}-${line}`;
    if (line.startsWith("### ")) return <h3 key={key} className="mt-4 text-base font-semibold text-ink">{line.slice(4)}</h3>;
    if (line.startsWith("## ")) return <h2 key={key} className="mt-4 text-lg font-semibold text-ink">{line.slice(3)}</h2>;
    if (line.startsWith("# ")) return <h1 key={key} className="mt-4 text-xl font-semibold text-ink">{line.slice(2)}</h1>;
    if (line.startsWith("- ")) return <li key={key} className="ml-5 list-disc text-ink-secondary">{line.slice(2)}</li>;
    return <p key={key} className="min-h-6 whitespace-pre-wrap text-sm leading-6 text-ink-secondary">{line || " "}</p>;
  });
}

function SaveStatus({ state }: { state: SaveState }) {
  if (state === "loading") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 py-1 text-[11px] font-medium text-ink-muted">
        <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
        Loading
      </span>
    );
  }
  if (state === "saving") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/35 bg-warning-soft px-2.5 py-1 text-[11px] font-medium text-warning">
        <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
        Saving
      </span>
    );
  }
  if (state === "error") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/35 bg-danger-soft px-2.5 py-1 text-[11px] font-medium text-danger">
        <span className="size-1.5 rounded-full bg-danger" aria-hidden="true" />
        Needs attention
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-success/35 bg-success-soft px-2.5 py-1 text-[11px] font-medium text-success">
      <Check className="size-3" aria-hidden="true" />
      Saved locally
    </span>
  );
}

export function DocumentEditor({ documentId }: { documentId: string }) {
  const router = useRouter();
  const service = getDocumentService();
  const autosaveRef = useRef<ReturnType<typeof service.createAutosave> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [showVersions, setShowVersions] = useState(false);
  const [restoreVersion, setRestoreVersion] = useState<DocumentVersion | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const load = useCallback(async () => {
    setSaveState("loading");
    setError(null);
    try {
      const nextDocument = await service.getDocument(documentId);
      if (!nextDocument || nextDocument.deletedAt) {
        setError("This document is not available in the active workspace.");
        setSaveState("error");
        return;
      }
      autosaveRef.current?.cancel();
      setDocument(nextDocument);
      setTitle(nextDocument.title);
      setContent(nextDocument.content);
      autosaveRef.current = service.createAutosave(nextDocument.id, nextDocument.revision, {
        onError: (nextError) => {
          setSaveState("error");
          setError(getDocumentErrorMessage(nextError, "Could not save this document."));
        },
      });
      setSaveState("saved");
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not load this document."));
      setSaveState("error");
    }
  }, [documentId, service]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      autosaveRef.current?.cancel();
    };
  }, [load]);

  const loadVersions = useCallback(async () => {
    try {
      setVersions(await service.listVersions(documentId));
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not load version history."));
    }
  }, [documentId, service]);

  const scheduleSave = (nextTitle: string, nextContent: string) => {
    if (!autosaveRef.current) return;
    setSaveState("saving");
    setError(null);
    void autosaveRef.current
      .schedule({ title: nextTitle, content: nextContent })
      .then((saved) => {
        setDocument(saved);
        setSaveState("saved");
      })
      .catch((nextError) => {
        setSaveState("error");
        setError(getDocumentErrorMessage(nextError, "Could not save this document."));
      });
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    scheduleSave(value, content);
  };
  const handleContentChange = (value: string) => {
    setContent(value);
    scheduleSave(title, value);
  };

  const insertMarkdown = (prefix: string, suffix = "") => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.slice(start, end);
    const nextContent = `${content.slice(0, start)}${prefix}${selected || "text"}${suffix}${content.slice(end)}`;
    setContent(nextContent);
    scheduleSave(title, nextContent);
    window.requestAnimationFrame(() => {
      textarea.focus();
      const nextCursor = start + prefix.length + (selected || "text").length + suffix.length;
      textarea.setSelectionRange(nextCursor, nextCursor);
    });
  };

  /** Real replacement (not an overlay): the selected characters are removed
   * from the document text and replaced by the [REDACTED] marker. */
  const redactSelection = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    if (start === end) return;
    const nextContent = `${content.slice(0, start)}[REDACTED]${content.slice(end)}`;
    handleContentChange(nextContent);
    window.requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + "[REDACTED]".length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const restore = async () => {
    if (!document || !restoreVersion) return;
    try {
      const restored = await service.restoreDocumentVersion(document.id, restoreVersion.id, document.revision);
      setRestoreVersion(null);
      setDocument(restored);
      setTitle(restored.title);
      setContent(restored.content);
      autosaveRef.current?.cancel();
      autosaveRef.current = service.createAutosave(restored.id, restored.revision);
      setSaveState("saved");
      await loadVersions();
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not restore that version."));
    }
  };

  const moveToTrash = async () => {
    if (!document) return;
    try {
      await service.deleteDocument(document.id, document.revision);
      router.push("/trash");
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not move this document to Trash."));
    }
  };

  const exportText = async (format?: ExportFormat) => {
    if (!document) return;
    setExportOpen(false);
    try {
      const output = await service.exportDocument(document.id, format ?? document.fileType);
      const blob = new Blob([output.content], { type: output.mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = output.filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (nextError) {
      setError(getDocumentErrorMessage(nextError, "Could not export this document."));
    }
  };

  const wordCount = useMemo(() => (content.trim() ? content.trim().split(/\s+/).length : 0), [content]);

  if (!document) {
    return (
      <div className="mx-auto max-w-6xl">
        {saveState === "loading" ? (
          <div className="space-y-3">
            <div className="h-9 w-1/3 animate-pulse rounded-lg bg-panel-raised" />
            <div className="h-96 animate-pulse rounded-xl border border-line bg-panel" />
          </div>
        ) : (
          <InlineNotice tone="danger" role="alert">
            {error ?? "Document unavailable."}
            <Link href="/documents" className="ml-2 font-semibold underline">
              Back to Documents
            </Link>
          </InlineNotice>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex min-w-0 items-center gap-2 text-[13px]">
          <Link href="/documents" className="inline-flex items-center gap-1.5 text-ink-secondary hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Documents
          </Link>
          <ChevronRight className="size-3.5 text-ink-muted" aria-hidden="true" />
          <span className="truncate font-medium text-ink">{document.title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SaveStatus state={saveState} />
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShareOpen(true)}
            leadingIcon={<Link2 className="size-3.5" aria-hidden="true" />}
          >
            Share
          </Button>
          <div className="relative">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setExportOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              leadingIcon={<Download className="size-3.5" aria-hidden="true" />}
            >
              Export
            </Button>
            {exportOpen && (
              <>
                <button
                  type="button"
                  aria-hidden="true"
                  tabIndex={-1}
                  className="fixed inset-0 z-20 cursor-default"
                  onClick={() => setExportOpen(false)}
                />
                <div
                  role="menu"
                  aria-label="Export format"
                  className="absolute right-0 top-full z-30 mt-1.5 w-44 overflow-hidden rounded-lg border border-line bg-panel py-1 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.7)]"
                >
                  {(
                    [
                      { format: "MD", label: "Markdown", ext: ".md", Icon: FileText },
                      { format: "TXT", label: "Plain text", ext: ".txt", Icon: File },
                      { format: "HTML", label: "Web page", ext: ".html", Icon: FileCode },
                      { format: "JSON", label: "Data (JSON)", ext: ".json", Icon: FileJson },
                    ] as const
                  ).map(({ format, label, ext, Icon }) => (
                    <button
                      key={format}
                      type="button"
                      role="menuitem"
                      onClick={() => void exportText(format)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink"
                    >
                      <Icon className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                      <span className="flex-1">{label}</span>
                      <span className="text-[11px] text-ink-muted">{ext}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <Button
            variant="danger-ghost"
            size="sm"
            onClick={() => setTrashOpen(true)}
            leadingIcon={<Trash2 className="size-3.5" aria-hidden="true" />}
          >
            Trash
          </Button>
        </div>
      </div>

      {error && (
        <InlineNotice tone="danger" role="alert">
          {error}
          <button type="button" className="ml-2 font-semibold underline" onClick={() => void load()}>
            Reload document
          </button>
        </InlineNotice>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_272px]">
        <section className="min-w-0 overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
          <div className="border-b border-line-subtle px-5 py-3.5">
            <label className="sr-only" htmlFor="document-title">
              Document title
            </label>
            <input
              id="document-title"
              value={title}
              onChange={(event) => handleTitleChange(event.target.value)}
              className="w-full bg-transparent text-[20px] font-semibold tracking-[-0.015em] text-ink outline-none placeholder:text-ink-muted"
              placeholder="Document title"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel-raised/70 px-4 py-2">
            <div className="flex flex-wrap items-center gap-1">
              <div className="flex items-center rounded-lg border border-line bg-sidebar-bg p-0.5">
                <button
                  type="button"
                  onClick={() => setPreview(false)}
                  aria-pressed={!preview}
                  className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${
                    !preview ? "bg-panel-raised text-ink" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Write
                </button>
                <button
                  type="button"
                  onClick={() => setPreview(true)}
                  aria-pressed={preview}
                  className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${
                    preview ? "bg-panel-raised text-ink" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Preview
                </button>
              </div>

              {!preview && (
                <>
                  <span className="mx-1.5 h-4 w-px bg-line" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => insertMarkdown("**", "**")}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink"
                    aria-label="Bold Markdown"
                  >
                    <Bold className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Bold</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("_", "_")}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink"
                    aria-label="Italic Markdown"
                  >
                    <Italic className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Italic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("## ")}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink"
                    aria-label="Heading Markdown"
                  >
                    <Heading2 className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Heading</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("- ")}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink"
                    aria-label="Bullet list Markdown"
                  >
                    <List className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">List</span>
                  </button>
                  <span className="mx-1.5 h-4 w-px bg-line" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={redactSelection}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft hover:text-accent-strong"
                    aria-label="Replace the selected text with a redaction marker"
                    title="Select text in the document, then press Redact — the characters are replaced by [REDACTED]"
                  >
                    <SquareDashed className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Redact</span>
                  </button>
                </>
              )}
            </div>

            <span className="text-[12px] tabular-nums text-ink-muted">
              {wordCount} {wordCount === 1 ? "word" : "words"}
            </span>
          </div>

          {preview ? (
            <div className="min-h-[520px] px-5 py-4" aria-label="Markdown preview">
              {renderMarkdownPreview(content)}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              aria-label="Document content"
              value={content}
              onChange={(event) => handleContentChange(event.target.value)}
              className="min-h-[520px] w-full resize-y bg-panel px-5 py-4 font-mono text-[13.5px] leading-6 text-ink outline-none placeholder:text-ink-muted"
              placeholder="Start writing. Markdown is supported as plain text."
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle bg-sidebar-bg/50 px-4 py-2 text-[11.5px] text-ink-muted">
            <span>{document.fileType === "MD" ? "Markdown document" : "Plain text document"}</span>
            <span className="tabular-nums">
              Revision {document.revision} · Updated {formatDocumentDate(document.updatedAt)}
            </span>
          </div>
        </section>

        <aside className="flex flex-col gap-3" aria-label="Document tools">
          <div className="overflow-hidden rounded-xl border border-line bg-panel">
            <div className="flex items-center justify-between border-b border-line-subtle px-4 py-3">
              <h2 className="text-[13px] font-semibold text-ink">Version history</h2>
              <button
                type="button"
                aria-label="Refresh version history"
                onClick={() => void loadVersions()}
                className="rounded-md p-1.5 text-ink-muted hover:bg-panel-hover hover:text-ink"
              >
                <History className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-3.5">
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  setShowVersions(true);
                  void loadVersions();
                }}
                leadingIcon={<Clock3 className="size-4" aria-hidden="true" />}
              >
                View versions
              </Button>
              <p className="mt-3 text-[12px] leading-5 text-ink-muted">
                Each saved content change creates a snapshot. Restoring one creates a new revision.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-panel p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-success" aria-hidden="true" />
              <h3 className="text-[13px] font-semibold text-ink">Local only</h3>
            </div>
            <p className="mt-2 text-[12.5px] leading-5 text-ink-secondary">
              This document stays in your browser’s local storage. No account or upload is required
              unless you choose to share an encrypted copy.
            </p>
          </div>
        </aside>
      </div>

      <Modal open={showVersions} title="Version history" onClose={() => setShowVersions(false)} size="lg">
        <div className="space-y-2">
          {versions.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-ink-secondary">No saved versions yet.</p>
          ) : (
            versions.map((version) => (
              <div
                key={version.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel-raised px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-ink">Version {version.version}</p>
                  <p className="mt-0.5 truncate text-[12px] tabular-nums text-ink-muted">
                    {formatDocumentDate(version.createdAt)} · {version.content.length} characters
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setRestoreVersion(version)}
                  leadingIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
                >
                  Restore
                </Button>
              </div>
            ))
          )}
        </div>
      </Modal>

      <Modal open={restoreVersion !== null} title="Restore this version?" onClose={() => setRestoreVersion(null)}>
        <p className="text-[13px] leading-6 text-ink-secondary">
          Version {restoreVersion?.version} will become the current document content. Your current
          content stays in version history.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRestoreVersion(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void restore()}>
            Restore version
          </Button>
        </div>
      </Modal>

      <Modal open={trashOpen} title="Move document to Trash?" onClose={() => setTrashOpen(false)}>
        <p className="text-[13px] leading-6 text-ink-secondary">
          “{document.title}” will leave the active document list. You can restore it from Trash.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setTrashOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger-ghost" onClick={() => void moveToTrash()}>
            Move to Trash
          </Button>
        </div>
      </Modal>

      <ShareDialog document={document} open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
