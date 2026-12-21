import { getHighlightedSegments } from "@/lib/privacy-engine";
import type { FindingCategory, SensitiveFinding } from "@/lib/privacy-engine";

const highlightClasses: Record<FindingCategory, string> = {
  EMAIL: "bg-primary-soft text-focus-ring ring-1 ring-inset ring-primary/35",
  PHONE: "bg-success-soft text-[#7ad3b0] ring-1 ring-inset ring-success/35",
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
      className="whitespace-pre-wrap break-words text-[13.5px] leading-6 text-ink"
    >
      {segments.map((segment, index) =>
        segment.findingId ? (
          <mark
            key={`${segment.findingId}-${index}`}
            data-finding-id={segment.findingId}
            data-category={segment.category}
            className={`rounded-[3px] px-1 py-[1px] ${highlightClasses[segment.category ?? "EMAIL"]}`}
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
