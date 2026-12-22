"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Eraser, FileText, ShieldCheck, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  openRedactPdf,
  runRedactionExport,
  type FlattenResult,
  type RedactPdfDocument,
  type RedactionProgress,
  type RedactionRegion,
  type RegionKind,
  type RegionRect,
} from "@/lib/pdf-redaction";
import { describeRedactError } from "./errors";
import { LimitationsPanel } from "./LimitationsPanel";
import { PageRedactionCanvas } from "./PageRedactionCanvas";
import { RegionList } from "./RegionList";

type Stage = "empty" | "loading" | "review" | "exporting" | "exported";

interface Notice {
  tone: "danger" | "warning" | "success";
  message: string;
}

function downloadBlob(blob: Blob, fileName: string): boolean {
  try {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

/**
 * PDF image redaction workspace. Regions (auto-detected image boxes and
 * manually drawn boxes) are flattened away in the browser: every page is
 * rasterized, selected pixels are painted solid black, and a new PDF is
 * assembled. Nothing is uploaded.
 */
export function PdfRedactWorkspace() {
  const [stage, setStage] = useState<Stage>("empty");
  const [doc, setDoc] = useState<RedactPdfDocument | null>(null);
  const [regions, setRegions] = useState<RedactionRegion[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activePage, setActivePage] = useState(1);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [progress, setProgress] = useState<RedactionProgress | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const manualCounterRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reset = useCallback(() => {
    setStage("empty");
    setDoc((current) => {
      void current?.source.cleanup?.().catch(() => undefined);
      return null;
    });
    setRegions([]);
    setSelectedIds([]);
    setActivePage(1);
    setNotice(null);
    setProgress(null);
    setDrawMode(false);
  }, []);

  const selectFile = useCallback(
    async (file: File) => {
      setNotice(null);
      setProgress({ phase: "loading", message: "Reading PDF locally…" });
      setStage("loading");
      try {
        const loaded = await openRedactPdf(file, {
          onProgress: (update) => {
            if (mountedRef.current) setProgress(update);
          },
        });
        if (!mountedRef.current) return;
        manualCounterRef.current = 0;
        setDoc(loaded);
        setRegions(loaded.pages.flatMap((page) => page.regions));
        // Detection is heuristic, but auto-include detected regions so users
        // see exactly what will be destroyed and can deselect anything.
        setSelectedIds(loaded.pages.flatMap((page) => page.regions.map((region) => region.id)));
        setActivePage(loaded.pages[0]?.pageNumber ?? 1);
        setDrawMode(false);
        setProgress(null);
        setStage("review");
      } catch (error) {
        if (!mountedRef.current) return;
        setDoc(null);
        setRegions([]);
        setSelectedIds([]);
        setProgress(null);
        setStage("empty");
        setNotice({ tone: "danger", message: describeRedactError(error, "open") });
      }
    },
    []
  );

  const onInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (selected) void selectFile(selected);
    event.target.value = "";
  };

  const activePageInfo = doc?.pages.find((page) => page.pageNumber === activePage) ?? doc?.pages[0];
  const activeRegions = activePageInfo
    ? regions.filter((region) => region.pageNumber === activePageInfo.pageNumber)
    : [];
  const selectedCount = regions.filter((region) => selectedIds.includes(region.id)).length;
  const pagesWithoutSelection =
    doc?.pages.filter((page) => !page.regions.some((region) => selectedIds.includes(region.id)))
      .length ?? 0;

  const toggleInclude = useCallback((id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }, []);

  const deleteRegion = useCallback((id: string) => {
    setRegions((current) => current.filter((region) => region.id !== id));
    setSelectedIds((current) => current.filter((item) => item !== id));
  }, []);

  const setRegionKind = useCallback((id: string, kind: RegionKind) => {
    setRegions((current) =>
      current.map((region) => (region.id === id ? { ...region, kind } : region))
    );
  }, []);

  const addManualBox = useCallback(
    (rect: RegionRect) => {
      if (!activePageInfo) return;
      manualCounterRef.current += 1;
      const id = `p${activePageInfo.pageNumber}-m${manualCounterRef.current}`;
      setRegions((current) => [
        ...current,
        {
          ...rect,
          id,
          pageNumber: activePageInfo.pageNumber,
          source: "manual" as const,
          kind: "text" as const,
        },
      ]);
      setSelectedIds((current) => [...current, id]);
    },
    [activePageInfo]
  );

  const handleExport = useCallback(async () => {
    if (!doc) return;
    const selected = regions.filter((region) => selectedIds.includes(region.id));
    if (selected.length === 0) {
      setNotice({ tone: "warning", message: "Select at least one region to redact." });
      return;
    }
    setNotice(null);
    setProgress({ phase: "rendering", message: "Preparing export…" });
    setStage("exporting");
    try {
      const result: FlattenResult = await runRedactionExport(doc, selected, {
        onProgress: (update) => {
          if (mountedRef.current) setProgress(update);
        },
      });
      const regionCount = result.flattenedRegions.reduce(
        (sum, entry) => sum + entry.regionCount,
        0
      );
      const downloaded = downloadBlob(result.blob, result.fileName);
      if (!mountedRef.current) return;
      setProgress(null);
      setStage(downloaded ? "exported" : "review");
      setNotice(
        downloaded
          ? {
              tone: "success",
              message: `Redacted PDF downloaded — ${result.pageCount} pages flattened and ${regionCount} regions destroyed.`,
            }
          : {
              tone: "danger",
              message: "The redacted PDF was built but the download failed. Please try exporting again.",
            }
      );
    } catch (error) {
      if (!mountedRef.current) return;
      setProgress(null);
      setStage("review");
      setNotice({ tone: "danger", message: describeRedactError(error, "export") });
    }
  }, [doc, regions, selectedIds]);

  const exporting = stage === "exporting";
  const busy = stage === "loading" || exporting;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Privacy"
        title="PDF Image Redaction"
        description="Open a PDF, mark image regions to destroy, and download a flattened copy. Pages are rasterized, redacted pixels are painted solid black, and a new PDF is assembled — all in this browser; the document is never uploaded."
        badge={
          <StatusBadge tone="success">
            <ShieldCheck className="size-3" aria-hidden="true" />
            Local flatten
          </StatusBadge>
        }
        actions={
          doc ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<X className="size-3.5" aria-hidden="true" />}
              onClick={reset}
              disabled={busy}
            >
              Start over
            </Button>
          ) : undefined
        }
      />

      {notice && (
        <InlineNotice
          tone={notice.tone}
          role={notice.tone === "success" ? "status" : "alert"}
        >
          {notice.message}
        </InlineNotice>
      )}

      {!doc && (
        <section
          className={`relative overflow-hidden rounded-2xl border border-dashed px-6 py-14 text-center ${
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
          <div className="relative z-10">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary-soft text-focus-ring">
              <Eraser className="size-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
              Upload a PDF to redact images
            </h2>
            <p className="mx-auto mt-1.5 max-w-lg text-[13px] leading-6 text-ink-secondary">
              Drop a PDF here, or choose a file. PDFs are limited to{" "}
              <span className="tabular-nums">25 MB</span> and{" "}
              <span className="tabular-nums">30</span> pages. Detected image regions
              are suggestions only — review every page before exporting.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {["PDF", "≤ 25 MB", "≤ 30 pages"].map((tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-line bg-panel-raised/90 px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary"
                >
                  {tag}
                </span>
              ))}
            </div>
            <Button
              className="mt-6"
              variant="primary"
              disabled={busy}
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
            accept=".pdf,application/pdf"
            onChange={onInputChange}
          />
        </section>
      )}

      {stage === "loading" && (
        <section className="rounded-xl border border-line bg-panel p-5" role="status" aria-live="polite">
          <p className="text-[13px] font-medium text-ink">
            {progress?.message ?? "Reading PDF locally…"}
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
            Pages are read, rendered and analyzed locally. Your document stays in this browser.
          </p>
        </section>
      )}

      {doc && activePageInfo && (stage === "review" || stage === "exporting" || stage === "exported") && (
        <section className="overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-panel-raised/60 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-ink">{doc.fileName}</p>
              <p className="text-[11.5px] tabular-nums text-ink-muted">
                {doc.pageCount} pages · {regions.length} regions · {selectedCount} included
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={drawMode ? "primary" : "secondary"}
                aria-pressed={drawMode}
                onClick={() => setDrawMode((current) => !current)}
                disabled={exporting}
              >
                {drawMode ? "Drawing — click page" : "Draw box"}
              </Button>
              <Button
                size="sm"
                variant="primary"
                leadingIcon={<Download className="size-3.5" aria-hidden="true" />}
                onClick={() => void handleExport()}
                disabled={exporting || selectedCount === 0}
              >
                {exporting ? "Exporting…" : "Apply redaction & export"}
              </Button>
            </div>
          </div>

          {exporting && (
            <div className="border-b border-line bg-panel-raised/40 px-4 py-3" role="status" aria-live="polite">
              <p className="text-[12.5px] font-medium text-ink">
                {progress?.message ?? "Preparing export…"}
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-sidebar-bg">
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
              <p className="mt-2 text-[11.5px] text-ink-muted">
                Every page is rasterized and re-assembled so the output has uniform
                flattened provenance. Keep this tab open.
              </p>
            </div>
          )}

          {pagesWithoutSelection > 0 && !exporting && (
            <div className="border-b border-line px-4 py-3">
              <InlineNotice tone="warning" role="status">
                {pagesWithoutSelection} of {doc.pageCount} pages have no redactions
                selected. Detection is heuristic — review every page before exporting.
              </InlineNotice>
            </div>
          )}

          <div className="grid gap-4 p-4 lg:grid-cols-[176px_minmax(0,1fr)_300px]">
            <nav aria-label="Document pages" className="flex gap-1.5 overflow-x-auto lg:flex-col lg:overflow-visible">
              {doc.pages.map((page) => {
                const isActive = page.pageNumber === activePageInfo.pageNumber;
                const included = page.regions.filter((region) => selectedIds.includes(region.id)).length;
                return (
                  <button
                    key={page.pageNumber}
                    type="button"
                    onClick={() => setActivePage(page.pageNumber)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex w-20 shrink-0 flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] tabular-nums ${
                      isActive
                        ? "border-primary/50 bg-primary-soft text-ink"
                        : "border-line bg-panel-raised/40 text-ink-secondary hover:bg-panel-hover"
                    }`}
                  >
                    {page.thumbnailUrl ? (
                      <img
                        src={page.thumbnailUrl}
                        alt=""
                        className="h-20 w-full rounded border border-line object-contain"
                      />
                    ) : (
                      <span className="flex h-20 w-full items-center justify-center rounded border border-line bg-sidebar-bg">
                        <FileText className="size-5 text-ink-muted" aria-hidden="true" />
                      </span>
                    )}
                    <span>Page {page.pageNumber}</span>
                    <span className={included > 0 ? "text-accent" : "text-ink-muted"}>
                      {included}/{page.regions.length}
                    </span>
                  </button>
                );
              })}
            </nav>

            <PageRedactionCanvas
              page={activePageInfo}
              source={doc.source}
              regions={activeRegions}
              selectedIds={selectedIds}
              drawMode={drawMode}
              onToggleInclude={toggleInclude}
              onDelete={deleteRegion}
              onAddManualBox={addManualBox}
            />

            <RegionList
              pageNumber={activePageInfo.pageNumber}
              pageWidth={activePageInfo.width}
              pageHeight={activePageInfo.height}
              regions={activeRegions}
              selectedIds={selectedIds}
              onToggleInclude={toggleInclude}
              onDelete={deleteRegion}
              onAddManualBox={addManualBox}
              onSetKind={setRegionKind}
            />
          </div>
        </section>
      )}

      <LimitationsPanel />
    </div>
  );
}
