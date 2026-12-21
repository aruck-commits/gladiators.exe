"use client";

import { getHighlightedSegments } from "@/lib/privacy-engine";
import type { FindingCategory, SensitiveFinding } from "@/lib/privacy-engine";

const highlightClasses: Record<FindingCategory, string> = {
  EMAIL: "bg-primary-soft text-focus-ring ring-1 ring-inset ring-primary/35",
  PHONE: "bg-success-soft text-success ring-1 ring-inset ring-success/35",
  NAME: "bg-warning-soft text-warning ring-1 ring-inset ring-warning/35",
  ADDRESS: "bg-warning-soft text-warning ring-1 ring-inset ring-warning/35",
  PAN: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/35",
  AADHAAR: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/35",
  PASSPORT: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/35",
  BANK_ACCOUNT: "bg-warning-soft text-warning ring-1 ring-inset ring-warning/35",
  IFSC: "bg-warning-soft text-warning ring-1 ring-inset ring-warning/35",
  UPI: "bg-primary-soft text-focus-ring ring-1 ring-inset ring-primary/35",
  PASSWORD: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/35",
  API_KEY: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/35",
  JWT: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/35",
  CREDENTIAL: "bg-danger-soft text-danger ring-1 ring-inset ring-danger/35",
  CUSTOM_KEYWORD: "bg-primary-soft text-focus-ring ring-1 ring-inset ring-primary/35",
  CUSTOM_PHRASE: "bg-primary-soft text-focus-ring ring-1 ring-inset ring-primary/35",
};

/** Preview of a value that is selected for redaction: solid redaction chip. */
const selectedClass =
  "rounded-[3px] px-1 py-[1px] bg-ink text-app-bg line-through decoration-[1.5px]";

export interface HighlightedTextProps {
  sourceText: string;
  findings: SensitiveFinding[];
  /** Findings currently selected for redaction (controls the chip preview). */
  selectedIds?: readonly string[];
  /** When provided, highlights are clickable to redact / unredact in place. */
  onFindingToggle?: (findingId: string) => void;
}

/**
 * Renders the original text as plain React text nodes, inserting <mark>
 * elements only at the exact engine-provided offsets.
 * dangerouslySetInnerHTML is deliberately never used for pasted content.
 */
export function HighlightedText({
  sourceText,
  findings,
  selectedIds,
  onFindingToggle,
}: HighlightedTextProps) {
  const segments = getHighlightedSegments(sourceText, findings);
  const selected = selectedIds ?? [];

  const toggleKeyDown = (findingId: string) => (event: React.KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onFindingToggle?.(findingId);
    }
  };

  return (
    <div
      data-testid="highlighted-text"
      className="whitespace-pre-wrap break-words text-[13.5px] leading-6 text-ink"
    >
      {segments.map((segment, index) => {
        const findingId = segment.findingId;
        if (!findingId) {
          return <span key={`plain-${index}`}>{segment.text}</span>;
        }
        const isSelected = selected.includes(findingId);
        return onFindingToggle ? (
          <mark
            key={`${findingId}-${index}`}
            data-finding-id={findingId}
            data-category={segment.category}
            data-selected={isSelected ? "true" : "false"}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            title={
              isSelected
                ? "Selected for redaction — click to keep this value visible"
                : "Kept visible — click to redact this value"
            }
            onClick={() => onFindingToggle(findingId)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onFindingToggle(findingId);
              }
            }}
            className={`cursor-pointer transition-colors ${
              isSelected
                ? selectedClass
                : `rounded-[3px] px-1 py-[1px] ${highlightClasses[segment.category ?? "EMAIL"]}`
            }`}
          >
            {segment.text}
          </mark>
        ) : (
          <mark
            key={`${findingId}-${index}`}
            data-finding-id={findingId}
            data-category={segment.category}
            className={`rounded-[3px] px-1 py-[1px] ${highlightClasses[segment.category ?? "EMAIL"]}`}
          >
            {segment.text}
          </mark>
        );
      })}
    </div>
  );
}
