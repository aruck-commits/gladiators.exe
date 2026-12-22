"use client";

import { useState } from "react";
import { Image as ImageIcon, Plus, TextCursorInput, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { RedactionRegion, RegionKind, RegionRect } from "@/lib/pdf-redaction";

const MIN_BOX_POINTS = 8;
const DEFAULT_BOX = { x: 12, y: 12, width: 160, height: 60 };

export interface RegionListProps {
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  regions: RedactionRegion[];
  selectedIds: readonly string[];
  onToggleInclude: (id: string) => void;
  onDelete: (id: string) => void;
  onAddManualBox: (rect: RegionRect) => void;
  onSetKind: (id: string, kind: RegionKind) => void;
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function numberFromInput(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Region management for the active page. The canvas overlay is a visual aid;
 * this list (checkboxes, numeric inputs, delete buttons) is the
 * keyboard-accessible way to manage redaction boxes.
 */
export function RegionList({
  pageNumber,
  pageWidth,
  pageHeight,
  regions,
  selectedIds,
  onToggleInclude,
  onDelete,
  onAddManualBox,
  onSetKind,
}: RegionListProps) {
  const [draft, setDraft] = useState<RegionRect>(DEFAULT_BOX);

  const maxWidth = Math.max(MIN_BOX_POINTS, pageWidth);
  const maxHeight = Math.max(MIN_BOX_POINTS, pageHeight);
  const width = clampNumber(draft.width, MIN_BOX_POINTS, maxWidth);
  const height = clampNumber(draft.height, MIN_BOX_POINTS, maxHeight);
  const x = clampNumber(draft.x, 0, Math.max(0, maxWidth - width));
  const y = clampNumber(draft.y, 0, Math.max(0, maxHeight - height));
  const canAdd = regions.length < 500;

  const handleAdd = () => {
    onAddManualBox({ x, y, width, height });
    setDraft(DEFAULT_BOX);
  };

  const inputClass =
    "h-8 w-[72px] rounded-md border border-line bg-sidebar-bg px-2 text-[12px] tabular-nums text-ink";

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[13.5px] font-semibold text-ink">Regions — page {pageNumber}</h3>
        <span className="text-[11.5px] tabular-nums text-ink-muted">
          {selectedIds.length}/{regions.length} included
        </span>
      </div>
      <p className="mt-1 text-[12px] leading-5 text-ink-muted">
        Outlines on the preview are visual aids only. Use this list — checkboxes,
        numeric inputs and delete buttons — to manage boxes from the keyboard.
      </p>

      <fieldset className="mt-3 rounded-lg border border-line bg-sidebar-bg/50 p-3">
        <legend className="px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-secondary">
          Add box
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["X", "x", 0, maxWidth],
              ["Y", "y", 0, maxHeight],
              ["Width", "width", MIN_BOX_POINTS, maxWidth],
              ["Height", "height", MIN_BOX_POINTS, maxHeight],
            ] as const
          ).map(([label, key, min, max]) => (
            <label key={key} className="flex items-center justify-between gap-2 text-[12px] text-ink-secondary">
              <span>{label}</span>
              <input
                type="number"
                min={min}
                max={max}
                step={1}
                value={draft[key]}
                aria-label={`Box ${label.toLowerCase()} in points`}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    [key]: numberFromInput(event.target.value, current[key]),
                  }))
                }
                className={inputClass}
              />
            </label>
          ))}
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="mt-2.5 w-full"
          disabled={!canAdd}
          leadingIcon={<Plus className="size-3.5" aria-hidden="true" />}
          onClick={handleAdd}
        >
          Add box to page {pageNumber}
        </Button>
      </fieldset>

      <ul className="mt-3 space-y-1.5" aria-label={`Redaction regions on page ${pageNumber}`}>
        {regions.map((region) => {
          const included = selectedIds.includes(region.id);
          const label =
            region.source === "detected"
              ? `Detected image · ${Math.round(region.width)}×${Math.round(region.height)} pt`
              : `Drawn box · ${Math.round(region.width)}×${Math.round(region.height)} pt at ${Math.round(region.x)},${Math.round(region.y)}`;
          return (
            <li
              key={region.id}
              className="rounded-lg border border-line bg-panel-raised/60 px-2.5 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="flex min-w-0 flex-1 items-start gap-2">
                  <input
                    type="checkbox"
                    checked={included}
                    onChange={() => onToggleInclude(region.id)}
                    aria-label={`Include ${label}`}
                    className="mt-0.5 size-3.5 shrink-0 accent-[var(--primary)]"
                  />
                  <span className="min-w-0 text-[12px] leading-4 text-ink-secondary">
                    {label}
                    <span className={`ml-1.5 text-[10.5px] font-semibold uppercase tracking-wide ${included ? "text-accent" : "text-ink-muted"}`}>
                      {included ? "Will redact" : "Skipped"}
                    </span>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => onDelete(region.id)}
                  aria-label={`Delete ${region.source === "detected" ? "detected region" : "drawn box"} on page ${pageNumber}`}
                  className="flex size-7 shrink-0 items-center justify-center rounded-md border border-transparent text-ink-muted hover:border-danger/30 hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 pl-[22px]">
                <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-muted">
                  Treat as
                </span>
                {(
                  [
                    ["image", "Image", ImageIcon],
                    ["text", "Text", TextCursorInput],
                  ] as const
                ).map(([kind, label, Icon]) => {
                  const active = region.kind === kind;
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => onSetKind(region.id, kind)}
                      aria-pressed={active}
                      title={
                        kind === "image"
                          ? "Picture content: the image is blacked out in place and page text stays selectable"
                          : "Text content: this page is flattened on export (text stops being selectable there)"
                      }
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                        active
                          ? kind === "image"
                            ? "border-primary/50 bg-primary-soft text-ink"
                            : "border-accent/50 bg-accent-soft text-ink"
                          : "border-line bg-panel text-ink-muted hover:text-ink"
                      }`}
                    >
                      <Icon className="size-3" aria-hidden="true" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
        {regions.length === 0 && (
          <li className="rounded-lg border border-dashed border-line px-2.5 py-3 text-[12px] text-ink-muted">
            No regions on this page yet. Detected images appear automatically; draw
            a box or add one with the numeric inputs above.
          </li>
        )}
      </ul>
    </div>
  );
}
