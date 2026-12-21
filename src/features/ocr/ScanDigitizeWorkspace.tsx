"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, FileImage, FileText, RotateCcw, ScanLine, Send, ShieldCheck, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getDocumentService } from "@/features/documents/documentService";
import { setPrivacyScanDraft } from "@/features/privacy-scan/scanHandoff";
import {
  composeDigitizedMarkdown,
  composePrivacyText,
  createOcrAdapter,
  OCR_FILE_LIMITS,
  OCR_LANGUAGES,
  OcrError,
  processScanFile,
  retryPdfPage,
  validateScanFile,
  type OcrPageResult,
  type OcrProgress,
  type PaddleOcrAdapter,
} from "@/lib/ocr";
import { formatLimit } from "@/lib/ocr/file-validation";

type Stage = "empty" | "ready" | "processing" | "results" | "error" | "cancelled" | "saved";

function errorMessage(error: unknown): string {
  if (error instanceof OcrError) return error.message;
  return error instanceof Error ? error.message : "The file could not be processed.";
}

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, "").trim() || "Digitized document";
}

export function ScanDigitizeWorkspace() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<"image" | "pdf" | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pages, setPages] = useState<OcrPageResult[]>([]);
  const [activePage, setActivePage] = useState(0);
  const [stage, setStage] = useState<Stage>("empty");
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [language, setLanguage] = useState("en");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const adapterRef = useRef<PaddleOcrAdapter | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      void adapterRef.current?.dispose();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl]
  );

  const selectFile = useCallback(
    async (candidate: File) => {
      try {
        const validated = await validateScanFile(candidate);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setFile(candidate);
        setKind(validated.kind);
        setPreviewUrl(URL.createObjectURL(candidate));
        setPages([]);
        setActivePage(0);
        setError(null);
        setProgress(null);
        setStage("ready");
      } catch (caught) {
        setError(errorMessage(caught));
        setStage("error");
      }
    },
    [previewUrl]
  );

  const onInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (selected) void selectFile(selected);
    event.target.value = "";
  };

  const process = async () => {
    if (!file) return;
    abortRef.current?.abort();
    const abortController = new AbortController();
    abortRef.current = abortController;
    const adapter = createOcrAdapter();
    adapterRef.current = adapter;
    setStage("processing");
    setError(null);
    setPages([]);
    try {
      const result = await processScanFile(file, adapter, {
        language: language as "en",
        signal: abortController.signal,
        onProgress: setProgress,
      });
      setPages(result.pages);
      setActivePage(0);
      setStage("results");
      if (result.warnings.length) setError(result.warnings.join(" "));
    } catch (caught) {
      if (caught instanceof OcrError && caught.code === "CANCELLED") setStage("cancelled");
      else {
        setError(errorMessage(caught));
        setStage("error");
      }
    } finally {
      await adapter.dispose();
      adapterRef.current = null;
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setStage("cancelled");
  };

  const retryPage = async () => {
    if (!file || kind !== "pdf" || !active || active.status !== "failed") return;
    const abortController = new AbortController();
    const adapter = createOcrAdapter();
    abortRef.current = abortController;
    adapterRef.current = adapter;
    setError(null);
    setStage("processing");
    try {
      const result = await retryPdfPage(file, active.pageNumber, adapter, {
        language: language as "en",
        signal: abortController.signal,
        onProgress: setProgress,
      });
      setPages((current) =>
        current.map((page) => (page.pageNumber === result.pageNumber ? result : page))
      );
      setStage("results");
    } catch (caught) {
      setError(errorMessage(caught));
      setStage("results");
    } finally {
      await adapter.dispose();
      adapterRef.current = null;
      abortRef.current = null;
    }
  };

  const updateText = (text: string) => {
    setPages((current) =>
      current.map((page, index) =>
        index === activePage ? { ...page, text, status: text.trim() ? "success" : "no-text" } : page
      )
    );
  };

  const saveDocument = async () => {
    if (!file || !pages.length) return;
    setSaving(true);
    setError(null);
    try {
      const document = await getDocumentService().createDocument({
        title: `${baseName(file.name)} — digitized`,
        content: composeDigitizedMarkdown(file.name, pages),
        fileType: "MD",
      });
      setStage("saved");
      router.push(`/documents/${document.id}`);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const sendToPrivacyScan = () => {
    setPrivacyScanDraft(composePrivacyText(pages));
    router.push("/privacy-scan");
  };

  const reset = () => {
    abortRef.current?.abort();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setKind(null);
    setPreviewUrl(null);
    setPages([]);
    setProgress(null);
    setError(null);
    setStage("empty");
  };

  const active = pages[activePage];
  const hasText = pages.some((page) => page.text.trim());

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Privacy"
        title="Scan & Digitize"
        description="Turn a local image or scanned PDF into editable text. OCR and PDF processing run in this browser; document contents are not uploaded."
        badge={
          <StatusBadge tone="success">
            <ShieldCheck className="size-3" aria-hidden="true" />
            Browser OCR
          </StatusBadge>
        }
        actions={
          file ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<X className="size-3.5" aria-hidden="true" />}
              onClick={reset}
            >
              Start over
            </Button>
          ) : undefined
        }
      />

      {error && (
        <InlineNotice tone={stage === "error" ? "danger" : "warning"} role={stage === "error" ? "alert" : "status"}>
          {error}
        </InlineNotice>
      )}
      {stage === "cancelled" && (
        <InlineNotice tone="warning" role="status">
          Processing cancelled. Your original file remains unchanged.
        </InlineNotice>
      )}

      {!file && (
        <section
          className={`dpriv-rise relative overflow-hidden rounded-2xl border border-dashed px-6 py-16 text-center ${
            dragging ? "border-primary bg-primary-soft/60" : "border-line-strong bg-panel"
          }`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const dropped = event.dataTransfer.files[0];
            if (dropped) void selectFile(dropped);
          }}
        >
          <div
            aria-hidden="true"
            className="dpriv-grid-bg pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_80%)]"
          />
          <div
            aria-hidden="true"
            className="dpriv-scan-sweep pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-primary/10 to-primary/25"
          >
            <div className="absolute inset-x-0 bottom-0 h-px bg-focus-ring/50" />
          </div>
          <div className="relative z-10">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary-soft text-focus-ring shadow-[0_8px_24px_rgba(75,139,216,0.2)]">
              <Upload className="size-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
              Upload a document to digitize
            </h2>
            <p className="mx-auto mt-1.5 max-w-lg text-[13px] leading-6 text-ink-secondary">
              Drop a PNG, JPEG, WEBP or PDF here, or choose a file. Images are limited to{" "}
              <span className="tabular-nums">{formatLimit(OCR_FILE_LIMITS.maxImageBytes)}</span> and
              PDFs to <span className="tabular-nums">{formatLimit(OCR_FILE_LIMITS.maxPdfBytes)}</span>{" "}
              / <span className="tabular-nums">{OCR_FILE_LIMITS.maxPdfPages}</span> pages.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {["PNG", "JPEG", "WEBP", "PDF"].map((fmt) => (
                <span
                  key={fmt}
                  className="rounded-md border border-line bg-panel-raised/90 px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary"
                >
                  {fmt}
                </span>
              ))}
            </div>
            <Button
              className="mt-6"
              variant="primary"
              leadingIcon={<Upload className="size-4" aria-hidden="true" />}
              onClick={() => inputRef.current?.click()}
            >
              Choose file
            </Button>
          </div>
          <input
            ref={inputRef}
            className="sr-only"
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
            onChange={onInputChange}
          />
        </section>
      )}

      {file && (
        <>
          {active?.status === "failed" && kind === "pdf" && (
            <div className="flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
                onClick={() => void retryPage()}
              >
                Retry page {active.pageNumber}
              </Button>
            </div>
          )}

          <section className="overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-panel-raised/60 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary-soft text-focus-ring">
                  {kind === "pdf" ? (
                    <FileText className="size-4" aria-hidden="true" />
                  ) : (
                    <FileImage className="size-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-ink">{file.name}</p>
                  <p className="text-[11.5px] tabular-nums text-ink-muted">
                    {(file.size / 1024 / 1024).toFixed(2)} MB · {kind === "pdf" ? "PDF" : "Image"}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="ocr-language" className="text-[12px] text-ink-muted">
                  OCR language
                </label>
                <select
                  id="ocr-language"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                  disabled={stage === "processing"}
                  className="h-9 rounded-lg border border-line bg-sidebar-bg px-2.5 text-[13px] text-ink"
                >
                  {OCR_LANGUAGES.map((item) => (
                    <option key={item.code} value={item.code} disabled={!item.available}>
                      {item.label}
                      {item.available ? "" : " — unavailable"}
                    </option>
                  ))}
                </select>
                {stage === "ready" && (
                  <Button
                    variant="primary"
                    size="sm"
                    leadingIcon={<ScanLine className="size-3.5" aria-hidden="true" />}
                    onClick={() => void process()}
                  >
                    Extract text
                  </Button>
                )}
                {stage === "processing" && (
                  <Button variant="danger-ghost" size="sm" onClick={cancel}>
                    Cancel
                  </Button>
                )}
              </div>
            </div>

            <div className="grid gap-4 p-4 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.4fr)]">
              <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl border border-line bg-sidebar-bg">
                {previewUrl && kind === "image" ? (
                  <img
                    src={previewUrl}
                    alt="Uploaded document preview"
                    className="max-h-[430px] max-w-full object-contain"
                  />
                ) : previewUrl ? (
                  <iframe title="Uploaded PDF preview" src={previewUrl} className="h-[430px] w-full" />
                ) : (
                  <FileText className="size-10 text-ink-muted" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                {stage === "processing" && (
                  <div className="rounded-xl border border-line bg-panel-raised p-5" role="status" aria-live="polite">
                    <p className="text-[13px] font-medium text-ink">
                      {progress?.message ?? "Preparing local OCR…"}
                    </p>
                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-sidebar-bg">
                      <div
                        className="h-full rounded-full bg-primary transition-[width]"
                        style={{
                          width: `${
                            progress?.total && progress.current
                              ? Math.max(5, (progress.current / progress.total) * 100)
                              : 12
                          }%`,
                        }}
                      />
                    </div>
                    <p className="mt-2.5 text-[12px] text-ink-muted">
                      Model assets may download during first use. Your document stays in this browser.
                    </p>
                  </div>
                )}
                {(stage === "ready" || stage === "cancelled") && (
                  <div className="rounded-xl border border-line bg-panel-raised p-5">
                    <p className="text-[13.5px] font-semibold text-ink">Ready to process</p>
                    <p className="mt-2 text-[13px] leading-6 text-ink-secondary">
                      Selectable PDF text is used directly where available. Image-only pages are
                      rendered locally and sent to the browser OCR engine.
                    </p>
                    <p className="mt-3 text-[12px] leading-5 text-ink-muted">
                      English is the only bundled and verified language in this milestone. Hindi,
                      Marathi and Telugu remain unavailable until compatible browser models are
                      verified.
                    </p>
                  </div>
                )}
                {stage === "error" && (
                  <div className="rounded-xl border border-danger/35 bg-danger-soft p-5">
                    <p className="text-[13.5px] font-semibold text-danger">Processing could not start</p>
                    <p className="mt-2 text-[13px] text-ink-secondary">
                      Choose another supported file or review the error above.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {pages.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-panel-raised/60 px-4 py-3">
                <div>
                  <h2 className="text-[13.5px] font-semibold text-ink">Review extracted text</h2>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    Correct OCR output before saving or scanning for privacy findings.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leadingIcon={<Send className="size-3.5" aria-hidden="true" />}
                    onClick={sendToPrivacyScan}
                    disabled={!hasText}
                  >
                    Send to Privacy Scan
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    leadingIcon={<FileText className="size-3.5" aria-hidden="true" />}
                    onClick={() => void saveDocument()}
                    disabled={!hasText || saving}
                  >
                    {saving ? "Saving…" : "Save as document"}
                  </Button>
                </div>
              </div>

              <div className="grid min-h-[420px] lg:grid-cols-[188px_minmax(0,1fr)]">
                <div className="border-b border-line bg-sidebar-bg/40 p-2 lg:border-b-0 lg:border-r">
                  {pages.map((page, index) => (
                    <button
                      key={page.pageNumber}
                      type="button"
                      onClick={() => setActivePage(index)}
                      className={`mb-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[12px] tabular-nums ${
                        index === activePage
                          ? "bg-primary-soft font-medium text-ink"
                          : "text-ink-secondary hover:bg-panel-hover"
                      }`}
                    >
                      <span>Page {page.pageNumber}</span>
                      {page.status === "failed" ? (
                        <AlertTriangle className="size-3.5 text-danger" aria-hidden="true" />
                      ) : page.lowConfidence ? (
                        <AlertTriangle className="size-3.5 text-warning" aria-hidden="true" />
                      ) : (
                        <span className="text-[11px] text-ink-muted">
                          {page.source === "ocr" ? "OCR" : "Text"}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                <div className="min-w-0 p-4">
                  {active && (
                    <>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge tone={active.source === "ocr" ? "primary" : "success"}>
                            {active.source === "ocr" ? "Local OCR" : "Selectable text"}
                          </StatusBadge>
                          {active.source === "ocr" && (
                            <span className="text-[12px] tabular-nums text-ink-muted">
                              Confidence {Math.round(active.averageConfidence * 100)}%
                            </span>
                          )}
                        </div>
                        {active.lowConfidence && (
                          <span className="flex items-center gap-1 text-[12px] text-warning">
                            <AlertTriangle className="size-3.5" aria-hidden="true" />
                            Review low-confidence text
                          </span>
                        )}
                      </div>
                      {active.status === "failed" ? (
                        <div className="rounded-xl border border-danger/35 bg-danger-soft p-4">
                          <p className="text-[13.5px] font-semibold text-danger">
                            Page {active.pageNumber} could not be processed
                          </p>
                          <p className="mt-1 text-[13px] text-ink-secondary">{active.error}</p>
                          <p className="mt-3 text-[12px] text-ink-muted">
                            Retry is available by selecting the file again after checking the source page.
                          </p>
                        </div>
                      ) : (
                        <textarea
                          aria-label={`Extracted text for page ${active.pageNumber}`}
                          value={active.text}
                          onChange={(event) => updateText(event.target.value)}
                          className="min-h-[340px] w-full resize-y rounded-lg border border-line bg-sidebar-bg px-3.5 py-3 text-[13.5px] leading-6 text-ink"
                          spellCheck={false}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
