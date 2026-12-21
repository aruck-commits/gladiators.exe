"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { RasterizablePdf, RedactPdfPageInfo, RedactionRegion, RegionRect } from "@/lib/pdf-redaction";

const PREVIEW_MAX_WIDTH = 780;
const PREVIEW_MAX_SCALE = 2;
/** Minimum drawn box size in PDF points. */
const MIN_DRAW_POINTS = 12;

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export interface PageRedactionCanvasProps {
  page: RedactPdfPageInfo;
  source: RasterizablePdf | null;
  regions: RedactionRegion[];
  selectedIds: readonly string[];
  drawMode: boolean;
  onToggleInclude: (id: string) => void;
  onDelete: (id: string) => void;
  onAddManualBox: (rect: RegionRect) => void;
}

function percentRect(rect: RegionRect, page: RedactPdfPageInfo) {
  const width = Math.max(1, page.width);
  const height = Math.max(1, page.height);
  return {
    left: `${clampNumber(rect.x, 0, width) / width * 100}%`,
    top: `${clampNumber(rect.y, 0, height) / height * 100}%`,
    width: `${clampNumber(rect.width, 0, width) / width * 100}%`,
    height: `${clampNumber(rect.height, 0, height) / height * 100}%`,
  };
}

/**
 * Large page preview with a percentage-positioned overlay of redaction
 * regions. The overlay (not the canvas) carries all interaction, so region
 * toggling and deletion work regardless of canvas rendering support.
 */
export function PageRedactionCanvas({
  page,
  source,
  regions,
  selectedIds,
  drawMode,
  onToggleInclude,
  onDelete,
  onAddManualBox,
}: PageRedactionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const drawingStartRef = useRef<{ x: number; y: number } | null>(null);
  const [renderFailure, setRenderFailure] = useState<{ pageNumber: number } | null>(null);
  const renderFailed = renderFailure?.pageNumber === page.pageNumber;
  const [draftRect, setDraftRect] = useState<RegionRect | null>(null);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas || !source) return;
    const render = async () => {
      try {
        const pdfPage = await source.getPage(page.pageNumber);
        const base = pdfPage.getViewport({ scale: 1 });
        const scale = Math.min(PREVIEW_MAX_SCALE, PREVIEW_MAX_WIDTH / Math.max(1, base.width));
        const viewport = pdfPage.getViewport({ scale });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No 2D rendering surface.");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        await pdfPage.render({ canvas, canvasContext: context, viewport });
        if (!cancelled) setRenderFailure(null);
      } catch {
        if (!cancelled) setRenderFailure({ pageNumber: page.pageNumber });
      }
    };
    void render();
    return () => {
      cancelled = true;
    };
  }, [source, page.pageNumber]);

  const pointFromEvent = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    return {
      x: clampNumber(((event.clientX - bounds.left) / width) * page.width, 0, page.width),
      y: clampNumber(((event.clientY - bounds.top) / height) * page.height, 0, page.height),
    };
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!drawMode || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    drawingStartRef.current = point;
    setDraftRect({ x: point.x, y: point.y, width: 0, height: 0 });
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drawingStartRef.current;
    if (!start) return;
    const point = pointFromEvent(event);
    setDraftRect({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    });
  };

  const finishDrawing = () => {
    const draft = draftRect;
    drawingStartRef.current = null;
    setDraftRect(null);
    if (!draft || draft.width < MIN_DRAW_POINTS || draft.height < MIN_DRAW_POINTS) return;
    const width = Math.min(draft.width, page.width - draft.x);
    const height = Math.min(draft.height, page.height - draft.y);
    onAddManualBox({ x: draft.x, y: draft.y, width, height });
  };

  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      <div
        className={`relative w-full max-w-[780px] overflow-hidden rounded-lg border border-line bg-sidebar-bg ${
          drawMode ? "cursor-crosshair" : ""
        }`}
        style={{ aspectRatio: `${Math.max(1, page.width)} / ${Math.max(1, page.height)}` }}
      >
        {renderFailed ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-6 text-center" role="status">
            <p className="text-[12.5px] font-medium text-warning">
              Page preview could not be rendered.
            </p>
            <p className="text-[11.5px] text-ink-muted">
              Region editing and export still work; boxes are positioned by page coordinates.
            </p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            aria-label={`Rendered preview of page ${page.pageNumber}`}
            className="block h-auto w-full"
          />
        )}

        <div
          ref={overlayRef}
          className={`absolute inset-0 ${drawMode ? "" : "pointer-events-none"}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrawing}
          onPointerCancel={finishDrawing}
        >
          {regions.map((region) => {
            const included = selectedIds.includes(region.id);
            const isManual = region.source === "manual";
            const outlineClass = included
              ? isManual
                ? "border-2 border-solid border-primary bg-primary/20"
                : "border-2 border-dashed border-accent bg-accent/20"
              : "border-2 border-dashed border-ink-muted/50 bg-panel/30";
            const description = `${isManual ? "Drawn redaction box" : "Detected image region"} on page ${page.pageNumber}, ${included ? "included" : "excluded"}. Activate to toggle.`;
            return (
              <div
                key={region.id}
                role="button"
                tabIndex={0}
                aria-pressed={included}
                aria-label={description}
                style={percentRect(region, page)}
                onClick={() => onToggleInclude(region.id)}
                onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onToggleInclude(region.id);
                  }
                }}
                className={`group absolute ${drawMode ? "pointer-events-none" : "pointer-events-auto"} ${outlineClass}`}
              >
                <button
                  type="button"
                  aria-label={`Delete ${isManual ? "drawn box" : "detected region"} outline on page ${page.pageNumber}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete(region.id);
                  }}
                  className="absolute -right-2.5 -top-2.5 flex size-5 items-center justify-center rounded-full border border-danger/40 bg-panel text-[11px] font-semibold leading-none text-danger opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
                >
                  ×
                </button>
              </div>
            );
          })}
          {draftRect && (
            <div
              aria-hidden="true"
              className="absolute border-2 border-solid border-primary bg-primary/25"
              style={percentRect(draftRect, page)}
            />
          )}
        </div>
      </div>
      <p className="text-[11.5px] text-ink-muted">
        Orange dashed = detected image region · blue solid = drawn box · dashed grey = excluded.
        Click a region to toggle it{drawMode ? "" : "; enable “Draw box” to mark new areas"}.
      </p>
    </div>
  );
}
