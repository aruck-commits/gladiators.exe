import { getHighlightedSegments } from "@/lib/privacy-engine";
import type { FindingCategory, SensitiveFinding } from "@/lib/privacy-engine";

const highlightClasses: Record<FindingCategory, string> = {
  EMAIL: "bg-primary-soft text-focus-ring",
  PHONE: "bg-success-soft text-[#7fd0b1]",
  NAME: "bg-warning-soft text-warning",
  ADDRESS: "bg-warning-soft text-warning",
  PAN: "bg-danger-soft text-danger",
  AADHAAR: "bg-danger-soft text-danger",
  PASSPORT: "bg-danger-soft text-danger",
  BANK_ACCOUNT: "bg-warning-soft text-warning",
  IFSC: "bg-warning-soft text-warning",
  UPI: "bg-primary-soft text-focus-ring",
  PASSWORD: "bg-danger-soft text-danger",
  API_KEY: "bg-danger-soft text-danger",
  JWT: "bg-danger-soft text-danger",
  CREDENTIAL: "bg-danger-soft text-danger",
  CUSTOM_KEYWORD: "bg-primary-soft text-focus-ring",
  CUSTOM_PHRASE: "bg-primary-soft text-focus-ring",
};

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
