import { getHighlightedSegments } from "@/lib/privacy-engine";
import type { SensitiveFinding } from "@/lib/privacy-engine";

const highlightClasses = {
  EMAIL: "bg-primary-soft text-focus-ring",
  PHONE: "bg-success-soft text-[#7fd0b1]",
} as const;

export interface HighlightedTextProps {
  sourceText: string;
  findings: SensitiveFinding[];
}

/**
 * Renders the original text as plain React text nodes, inserting <mark>
 * elements only at the exact engine-provided offsets.
 * dangerouslySetInnerHTML is deliberately never used for pasted content.
 */
export function HighlightedText({ sourceText, findings }: HighlightedTextProps) {
  const segments = getHighlightedSegments(sourceText, findings);

  return (
    <div
      data-testid="highlighted-text"
      className="whitespace-pre-wrap break-words text-sm leading-6 text-ink"
    >
      {segments.map((segment, index) =>
        segment.findingId ? (
          <mark
            key={`${segment.findingId}-${index}`}
            data-finding-id={segment.findingId}
            data-category={segment.category}
            className={`rounded-[2px] px-0.5 ${highlightClasses[segment.category ?? "EMAIL"]}`}
          >
            {segment.text}
          </mark>
        ) : (
          <span key={`plain-${index}`}>{segment.text}</span>
        )
      )}
    </div>
  );
}
